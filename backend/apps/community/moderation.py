"""Reports and moderation for Jaago Voices (task 3.9). Mirrors ReportDialog (VoicesGate.tsx), the
"Voices report queue" (AdminDashboard.tsx) and README sections 7.3 and 13.1.

How it works
  * Any signed-in member can report a post or a reply, once each, with one of five reasons.
  * 3 reports from different members hold the item back until an admin looks at it ("auto-hide").
  * The admin queue lists reported items, most reported first, with who vouched for the author.
  * KEEP clears the reports and puts a held item back. The item stays live.
  * REMOVE & MUTE takes the item down for good, mutes the author, and flags the author's voucher so the
    JAAGO team can contact them. A muted member can still read, report and vote.
  * An AI score (when a moderation job supplies one) goes into the same queue; a very high one holds the item.
Every step is written to the moderation log, which is never edited.
"""
from datetime import datetime
from datetime import time as dtime

from django.db import IntegrityError, transaction
from django.db.models import Count, F, Max, Q, Value
from django.db.models.functions import Coalesce
from django.utils import timezone

from apps.accounts.models import User, Role
from apps.accounts.models import TrustRecord
from apps.impact.hooks import audit, notify

from . import trust as T
from .models import ModerationLog, Mute, Post, Reply, Report

AUTO_HOLD_REPORTS = 3        # the number the frontend's official update promises
AI_HOLD_SCORE = 0.9          # an AI estimate at or above this holds the item for review
MAX_REPORTS_PER_DAY = 10     # one member cannot bury the queue, or run a brigade alone
SNIPPET = 200

HELD = "Held for review"          # hidden_reason prefixes: held items can come back, removed ones cannot
REMOVED = "Removed by an admin"
SOURCES = Report.Source
LOG = ModerationLog.Action


class ModerationError(Exception):
    def __init__(self, message, status=400):
        super().__init__(message)
        self.message, self.status = message, status


# ----------------------------------------------------------------------------- targets

def get_target(kind, pk):
    """The post or reply, with its author. None when it does not exist."""
    if kind == "post":
        return Post.objects.select_related("author__user").filter(pk=pk).first()
    if kind == "reply":
        return Reply.objects.select_related("author__user", "post").filter(pk=pk).first()
    raise ModerationError("type must be post or reply.")


def _where(kind, obj) -> dict:
    return {"post": obj} if kind == "post" else {"reply": obj}


def _model(kind):
    return Post if kind == "post" else Reply


def is_visible(kind, obj) -> bool:
    return not obj.hidden and (kind == "post" or not obj.post.hidden)


def is_held(obj) -> bool:
    return obj.hidden and obj.hidden_reason.startswith(HELD)


def _admin_author(obj) -> bool:
    return obj.author.user.role == Role.MAIN_ADMIN  # the root of the chain is never held back by reports or muted


def set_hidden(kind, obj, hidden: bool, reason="") -> bool:
    """Hides or restores an item. A hidden reply no longer counts in its post's reply total.
    The update is conditional, so two things happening at once cannot count a reply twice."""
    model = _model(kind)
    changed = model.objects.filter(pk=obj.pk, hidden=not hidden).update(hidden=hidden, hidden_reason=reason if hidden else "")
    if changed and kind == "reply":
        if hidden:
            Post.objects.filter(pk=obj.post_id, replies_count__gt=0).update(replies_count=F("replies_count") - 1)
        else:
            Post.objects.filter(pk=obj.post_id).update(replies_count=F("replies_count") + 1)
    if not changed and hidden:
        model.objects.filter(pk=obj.pk).update(hidden_reason=reason)  # already hidden: only the reason changes
    obj.hidden, obj.hidden_reason = hidden, (reason if hidden else "")
    return bool(changed)


def _log(action, admin=None, kind="", obj=None, voucher=None, note=""):
    ModerationLog.objects.create(action=action, admin=admin, target_type=kind, target_id=obj.pk if obj else None,
                                 author=obj.author if obj else None, voucher=voucher, note=note[:200])


def snippet(kind, obj) -> str:
    text = f"{obj.title} — {obj.body}" if kind == "post" else obj.body
    return text if len(text) <= SNIPPET else text[:SNIPPET - 1] + "…"


# ----------------------------------------------------------------------------- reporting

def report(member, kind, target_id, reason) -> dict:
    """A member reports a post or reply. Three reports from different members hold it for review."""
    if reason not in Report.REASONS:
        raise ModerationError("Pick one of the listed reasons.")
    obj = get_target(kind, target_id)
    if obj is None or not is_visible(kind, obj):
        raise ModerationError(f"That {kind} was not found.", 404)
    if obj.author_id == member.pk:
        raise ModerationError(f"You cannot report your own {kind}.")
    where = _where(kind, obj)
    if Report.objects.filter(reporter=member, **where).exists():
        raise ModerationError("You already reported this — admins have it in their queue.", 409)
    start = timezone.make_aware(datetime.combine(timezone.localdate(), dtime.min))
    if Report.objects.filter(reporter=member, created_at__gte=start).count() >= MAX_REPORTS_PER_DAY:
        raise ModerationError(f"You can send at most {MAX_REPORTS_PER_DAY} reports a day.", 429)
    try:
        with transaction.atomic():
            Report.objects.create(reporter=member, source=SOURCES.MEMBER, reason=reason, **where)
    except IntegrityError:  # the same member, twice at once
        raise ModerationError("You already reported this — admins have it in their queue.", 409)
    n = Report.objects.filter(source=SOURCES.MEMBER, resolved_at__isnull=True, **where).count()
    held = False
    if n >= AUTO_HOLD_REPORTS and not _admin_author(obj):
        with transaction.atomic():
            if set_hidden(kind, obj, True, f"{HELD} ({n} reports)"):
                _log(LOG.AUTO_HOLD, kind=kind, obj=obj, note=f"{n} reports")
                held = True
    return {"reported": True, "held": held}


def apply_ai_score(kind, target_id, score: float, label="AI: toxicity"):
    """Called by a moderation job (Perspective API or similar) when it scores an item. Puts the item in the
    admin queue; a score of 0.9 or more also holds it for review. An item an admin already reviewed is left alone."""
    if not 0 <= score <= 1:
        raise ModerationError("The score must be between 0 and 1.")
    obj = get_target(kind, target_id)
    if obj is None:
        return None
    where = _where(kind, obj)
    row = Report.objects.filter(source=SOURCES.AI, **where).first()
    if row is not None and row.resolved_at is not None:
        return row
    if row is None:
        row = Report.objects.create(source=SOURCES.AI, reason=label[:60], score=score, **where)
    else:
        Report.objects.filter(pk=row.pk).update(score=score, reason=label[:60])
        row.score = score
    if score >= AI_HOLD_SCORE and is_visible(kind, obj) and not _admin_author(obj):
        with transaction.atomic():
            if set_hidden(kind, obj, True, f"{HELD} (AI score {score:.2f})"):
                _log(LOG.AI_HOLD, kind=kind, obj=obj, note=f"score {score:.2f}")
    return row


# ----------------------------------------------------------------------------- mutes

def active_mute(member):
    return Mute.objects.filter(member=member, lifted_at__isnull=True).first()


def mute(member, admin, reason="") -> bool:
    """Mutes the member. Returns False if they were already muted."""
    try:
        with transaction.atomic():
            Mute.objects.create(member=member, created_by=admin, reason=reason[:200])
    except IntegrityError:
        return False
    return True


def lift_mute(admin, member) -> Mute:
    m = active_mute(member)
    if m is None:
        raise ModerationError("This member is not muted.", 409)
    with transaction.atomic():
        m.lifted_at, m.lifted_by = timezone.now(), admin
        m.save(update_fields=["lifted_at", "lifted_by"])
        ModerationLog.objects.create(action=LOG.UNMUTE, admin=admin, author=member)
        audit(admin, "voices.unmute", f"member={member.pk}")
    notify(member, "You can post in Jaago Voices again", "Your mute was lifted.")
    return m


# ----------------------------------------------------------------------------- the admin's decisions

def keep(admin, kind, pk) -> dict:
    """The item stays live and its reports are cleared. A held item comes back."""
    obj = get_target(kind, pk)
    if obj is None:
        raise ModerationError(f"That {kind} was not found.", 404)
    if obj.hidden and not is_held(obj):
        raise ModerationError("This item was removed.", 409)
    with transaction.atomic():
        cleared = Report.objects.filter(resolved_at__isnull=True, **_where(kind, obj)).update(resolved_at=timezone.now())
        if cleared == 0 and not obj.hidden:
            raise ModerationError("There is nothing to review on this item.", 409)
        restored = set_hidden(kind, obj, False) if obj.hidden else False
        _log(LOG.KEEP, admin=admin, kind=kind, obj=obj)
        audit(admin, "voices.keep", f"{kind}={pk}")
    return {"kept": True, "restored": restored, "reportsCleared": cleared}


def remove_and_mute(admin, kind, pk, note="") -> dict:
    """The item comes down for good, the author is muted, and their voucher is flagged to be contacted."""
    obj = get_target(kind, pk)
    if obj is None:
        raise ModerationError(f"That {kind} was not found.", 404)
    if obj.hidden and not is_held(obj):
        raise ModerationError("This item was already removed.", 409)
    author = obj.author
    note = (note or "").strip()[:200]
    with transaction.atomic():
        set_hidden(kind, obj, True, f"{REMOVED}" + (f": {note}" if note else ""))
        Report.objects.filter(resolved_at__isnull=True, **_where(kind, obj)).update(resolved_at=timezone.now())
        muted = not _admin_author(obj)  # the main admin cannot be muted; anyone else is, newly or already
        if muted:
            mute(author, admin, f"Removed a {kind}" + (f": {note}" if note else ""))
        trust = T.trust_of(author)
        flag = T.flag_voucher(trust, "removed_post", note or snippet(kind, obj)[:100], admin) if trust else None
        voucher = flag.voucher if flag else None
        _log(LOG.REMOVE, admin=admin, kind=kind, obj=obj, voucher=voucher, note=note)
        audit(admin, "voices.remove", f"{kind}={pk} author={author.pk}")
    notify(author, f"Your {kind} was removed",
           "It broke the Community Guidelines. You are muted from posting and replying; you can still read and report." if muted
           else "It broke the Community Guidelines.")
    return {"removed": True, "authorMuted": muted, "voucherFlagged": flag is not None,
            "voucher": voucher.jaago_id if voucher else None, "author": author.jaago_id}


# ----------------------------------------------------------------------------- the queue

def open_groups(kind=""):
    """Reported items, most reported first, then the one with the highest AI score, then the newest report."""
    qs = Report.objects.filter(resolved_at__isnull=True)
    if kind == "post":
        qs = qs.filter(post__isnull=False)
    elif kind == "reply":
        qs = qs.filter(reply__isnull=False)
    return (qs.values("post_id", "reply_id")
            .annotate(reports=Count("id", filter=Q(source=SOURCES.MEMBER)), score=Coalesce(Max("score"), Value(0.0)), last=Max("created_at"))
            .order_by("-reports", "-score", "-last", "post_id", "reply_id"))


def queue_rows(groups) -> list:
    """The page of groups as the admin screen's rows (the frontend's FlaggedPost). A handful of queries, not one per row."""
    post_ids = [g["post_id"] for g in groups if g["post_id"]]
    reply_ids = [g["reply_id"] for g in groups if g["reply_id"]]
    posts = Post.objects.filter(pk__in=post_ids).select_related("author__user").in_bulk()
    replies = Reply.objects.filter(pk__in=reply_ids).select_related("author__user", "post").in_bulk()

    reasons = {}
    for r in (Report.objects.filter(resolved_at__isnull=True).filter(Q(post_id__in=post_ids) | Q(reply_id__in=reply_ids))
              .values("post_id", "reply_id", "reason").annotate(n=Count("id")).order_by("-n", "reason")):
        reasons.setdefault((r["post_id"], r["reply_id"]), []).append({"reason": r["reason"], "count": r["n"]})

    author_ids = {o.author_id for o in [*posts.values(), *replies.values()]}
    vouchers = {t.member_id: t for t in TrustRecord.objects.filter(member_id__in=author_ids).select_related("vouched_by__member_profile")}
    muted_ids = set(Mute.objects.filter(member_id__in=author_ids, lifted_at__isnull=True).values_list("member_id", flat=True))

    rows = []
    for g in groups:
        kind, pk = ("post", g["post_id"]) if g["post_id"] else ("reply", g["reply_id"])
        obj = (posts if kind == "post" else replies).get(pk)
        if obj is None:
            continue
        t = vouchers.get(obj.author_id)
        voucher_profile = getattr(t.vouched_by, "member_profile", None) if t else None
        why = reasons.get((g["post_id"], g["reply_id"]), [])
        rows.append({
            "type": kind, "id": pk, "author": obj.author.jaago_id, "authorName": obj.author.name,
            "vouchedBy": (voucher_profile.jaago_id if voucher_profile else "main-admin") if t else None,
            "vouchedByName": (voucher_profile.name if voucher_profile else "Main admin") if t else None,
            "content": snippet(kind, obj), "flagReason": why[0]["reason"] if why else "", "reasons": why,
            "reports": g["reports"], "score": round(g["score"], 2), "date": obj.created_at.date().isoformat(),
            "status": "Flagged", "held": is_held(obj), "authorMuted": obj.author_id in muted_ids,
            "lastReportAt": g["last"].isoformat(),
        })
    return rows
