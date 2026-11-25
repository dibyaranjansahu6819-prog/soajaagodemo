"""Voices trust, built on Person 1's trust records and disclaimer (apps/accounts/trust.py, disclaimer.py).

WHO OWNS WHAT
  Person 1 owns who is trusted and who vouched for whom: `TrustRecord` (append-only, a chain that always ends at a main
  admin) and the endpoints member/vouch, member/trust and admin/trust/founding. Person 1 also owns the disclaimer:
  `DisclaimerAcceptance` and member/disclaimer. This module never writes either table.

  Person 3 adds what Voices needs on top:
    * a member who was vouched for (not added by the main admin) is *pending* until 2 QR-verified activities;
    * the main admin can *revoke* Voices access (`TrustRevocation`, kept beside the records, which never change);
    * the voucher of someone who was revoked or whose post was removed is *flagged* so the team can contact them.

How a member becomes trusted (README section 7.2): a main admin seeds founding members; after that a member with a trust
record vouches for an SOA student they know (Person 1's rule: the voucher needs only a record, not 2 activities).
"""
from django.db import IntegrityError, transaction
from django.db.models import Count, Exists, OuterRef, Q, Subquery
from django.db.models.functions import Coalesce
from django.utils import timezone

from apps.accounts import disclaimer as D
from apps.accounts import trust as P1
from apps.accounts.models import Role, TrustRecord
from apps.accounts.profiles import display_name
from apps.impact.hooks import audit, notify
from apps.impact.models import Contribution
from apps.impact.services import events_attended

from .models import TrustRevocation, VoucherFlag
from .rules import MIN_OFFLINE_ACTIVITIES

TRUSTED, PENDING, REVOKED, NONE = "trusted", "pending", "revoked", "none"
CHAIN_MAX = 10               # same depth limit as the admin screen
CHECKIN_SOURCES = [Contribution.Source.QR_SCAN, Contribution.Source.MANUAL]


class TrustError(Exception):
    """A trust action that cannot be done. `status` is the HTTP code the view returns."""

    def __init__(self, message, status=400):
        super().__init__(message)
        self.message, self.status = message, status


# ----------------------------------------------------------------------------- status

def founding(record) -> bool:
    """True when the main admin let this member in (the root of the chain): trusted at once."""
    return record.vouched_by.role == Role.MAIN_ADMIN


def status_of(record, offline: int, revoked: bool = False) -> str:
    """trusted / pending / revoked for a member who has a trust record."""
    if revoked:
        return REVOKED
    if founding(record) or offline >= MIN_OFFLINE_ACTIVITIES:
        return TRUSTED
    return PENDING


def trust_of(member):
    """The member's Person 1 trust record (with the voucher loaded), or None."""
    return TrustRecord.objects.select_related("vouched_by").filter(member=member).first()


def revoked(member) -> bool:
    return TrustRevocation.objects.filter(member=member).exists()


def user_is_revoked(user) -> bool:
    """Used by Person 1's vouch service: a member whose Voices access was removed cannot vouch."""
    return TrustRevocation.objects.filter(member__user_id=user.pk).exists()


def member_status(member) -> str:
    """The member's trust status. Used by Voices access on every post. It asks Person 1's `is_trusted` first, so a
    broken or disabled chain never counts as trusted."""
    record = trust_of(member)
    if record is None or not P1.is_trusted(member.user):
        return NONE
    return status_of(record, events_attended(member), revoked(member))


def is_trusted(member) -> bool:
    return member_status(member) == TRUSTED


def _offline_subquery():
    """Distinct events where an organiser marked the row's member present, as a column."""
    return Coalesce(Subquery(
        Contribution.objects.filter(member=OuterRef("member_id"), source__in=CHECKIN_SOURCES, status=Contribution.Status.VERIFIED)
        .order_by().values("member").annotate(n=Count("event", distinct=True)).values("n")[:1]
    ), 0)


def with_offline(qs):
    """TrustRecord rows with `offline` (verified check-ins) and `revoked` (Voices access removed) as columns."""
    return qs.annotate(offline=_offline_subquery(), revoked=Exists(TrustRevocation.objects.filter(member=OuterRef("member_id"))))


def statuses_for(member_ids) -> dict:
    """{member pk: status} for many members at once (the admin Members table): a few queries however many members."""
    rows = with_offline(TrustRecord.objects.filter(member_id__in=member_ids)).select_related("vouched_by")
    return {t.member_id: status_of(t, t.offline, t.revoked) for t in rows}


# ----------------------------------------------------------------------------- the member's own view

def my_trust(member) -> dict:
    """What the profile and the "Get someone verified" card need."""
    t = trust_of(member)
    offline = events_attended(member)
    given = TrustRecord.objects.filter(vouched_by_id=member.user_id).select_related("member").order_by("-created_at", "-id")[:50]
    base = {"offline": offline, "needed": MIN_OFFLINE_ACTIVITIES,
            "vouchesGiven": [{"jaagoId": g.member.jaago_id, "note": g.note, "at": g.created_at.isoformat()} for g in given]}
    if t is None:
        return {**base, "status": NONE, "vouchedBy": None, "at": None, "canVouch": False}
    status = status_of(t, offline, revoked(member))
    voucher = {"name": "Main admin", "mainAdmin": True} if founding(t) else {"name": display_name(t.vouched_by), "mainAdmin": False}
    # Person 1's rule: a trust record is enough to vouch (a revoked member cannot)
    return {**base, "status": status, "vouchedBy": voucher, "at": t.created_at.isoformat(), "canVouch": status != REVOKED}


# ----------------------------------------------------------------------------- the main admin

def flag_voucher(record, reason, detail="", admin=None):
    """Mark that the team must contact this member's voucher. Returns None when the main admin let them in (nobody to
    contact) or the voucher has no member profile. Task 3.9 calls this when it removes someone's post."""
    if record is None or founding(record):
        return None
    voucher = getattr(record.vouched_by, "member_profile", None)
    if voucher is None:
        return None
    return VoucherFlag.objects.create(member=record.member, voucher=voucher, reason=reason, detail=detail[:200], created_by=admin)


def revoke(admin, member, reason="") -> TrustRevocation:
    """Voices access is taken away: the member can no longer post, reply or vouch. Their voucher is flagged. It does
    NOT cascade to the people they vouched for."""
    t = trust_of(member)
    if t is None:
        raise TrustError("This member is not on the trust list.", 404)
    reason = (reason or "").strip()[:200]
    try:
        with transaction.atomic():
            rev = TrustRevocation.objects.create(member=member, revoked_by=admin, reason=reason)
            flag_voucher(t, VoucherFlag.Reason.REVOKED, reason, admin)
            audit(admin, "trust.revoke", member, extra={"reason": reason})
    except IntegrityError:
        raise TrustError("Trust was already revoked.", 409)
    notify(member, "Your Voices access was removed", "You can still read and report in Jaago Voices.")
    return rev


def contact_voucher(admin, member, note="") -> VoucherFlag:
    """The admin contacts the voucher. Recorded as done, and the voucher gets a message."""
    t = trust_of(member)
    if t is None:
        raise TrustError("This member is not on the trust list.", 404)
    if founding(t):
        raise TrustError("The main admin added this member, so there is no voucher to contact.")
    with transaction.atomic():
        flag = flag_voucher(t, VoucherFlag.Reason.MANUAL, note, admin)
        if flag is None:
            raise TrustError("This member's voucher cannot be contacted.")
        VoucherFlag.objects.filter(pk=flag.pk).update(contacted_at=timezone.now(), contacted_by=admin)
        audit(admin, "trust.contact_voucher", member, extra={"voucher": flag.voucher.jaago_id})
    notify(t.vouched_by, "The JAAGO team would like to talk to you", f"About a member you vouched for: {member.jaago_id}.")
    flag.refresh_from_db()
    return flag


def mark_contacted(admin, flag) -> VoucherFlag:
    if flag.contacted_at is not None:
        raise TrustError("Already marked as contacted.", 409)
    with transaction.atomic():
        flag.contacted_at, flag.contacted_by = timezone.now(), admin
        flag.save(update_fields=["contacted_at", "contacted_by"])
        audit(admin, "trust.flag_contacted", f"flag:{flag.pk}")
    return flag


def chain(member) -> list:
    """member -> voucher -> ... -> main admin, as the admin screen draws it. Stops at CHAIN_MAX."""
    out, current = [], member
    while current is not None and len(out) < CHAIN_MAX:
        t = trust_of(current)
        if t is None:
            break
        voucher = getattr(t.vouched_by, "member_profile", None)
        out.append({
            "jaagoId": current.jaago_id, "name": current.name, "college": current.college,
            "status": status_of(t, events_attended(current), revoked(current)),
            "vouchedBy": voucher.jaago_id if voucher else "main-admin",
        })
        current = voucher
    return out


# ----------------------------------------------------------------------------- the admin list

def row_json(t) -> dict:
    """One row of the admin's "Vouch records". Expects `t.offline` and `t.revoked` (with_offline), and `member` and
    `vouched_by__member_profile` loaded."""
    voucher = getattr(t.vouched_by, "member_profile", None)
    return {
        "jaagoId": t.member.jaago_id, "name": t.member.name, "college": t.member.college,
        "vouchedBy": voucher.jaago_id if voucher else "main-admin",
        "vouchedByName": voucher.name if voucher else "Main admin",
        "offline": t.offline, "needed": MIN_OFFLINE_ACTIVITIES,
        "at": t.created_at.date().isoformat(), "status": status_of(t, t.offline, t.revoked), "note": t.note,
    }


_FOUNDING = Q(vouched_by__role=Role.MAIN_ADMIN)


def counts(qs) -> dict:
    """The three cards above the list, for the whole table whatever page is shown."""
    revoked_now = Q(member__voices_revocation__isnull=False)  # a join: the correlated subquery misbehaves inside an aggregate
    live = Q(member__voices_revocation__isnull=True)
    return with_offline(qs).aggregate(
        trusted=Count("id", filter=live & (_FOUNDING | Q(offline__gte=MIN_OFFLINE_ACTIVITIES))),
        pending=Count("id", filter=live & ~_FOUNDING & Q(offline__lt=MIN_OFFLINE_ACTIVITIES)),
        revoked=Count("id", filter=revoked_now),
        founding=Count("id", filter=_FOUNDING),
    )


def filter_status(qs, status):
    live = Q(revoked=False)
    if status == REVOKED:
        return qs.filter(revoked=True)
    if status == TRUSTED:
        return qs.filter(live & (_FOUNDING | Q(offline__gte=MIN_OFFLINE_ACTIVITIES)))
    if status == PENDING:
        return qs.filter(live).exclude(_FOUNDING).filter(offline__lt=MIN_OFFLINE_ACTIVITIES)
    return qs


def search(qs, q):
    q = (q or "").strip()[:60]
    if not q:
        return qs
    return qs.filter(Q(member__jaago_id__icontains=q) | Q(member__name__icontains=q) | Q(member__college__icontains=q))


# ----------------------------------------------------------------------------- the disclaimer (Person 1 owns the record)

def disclaimer_status(member) -> dict:
    row = D.current_acceptance(member)
    return {"accepted": row is not None, "version": D.current_version(),
            "acceptedAt": row.accepted_at.isoformat() if row else None}
