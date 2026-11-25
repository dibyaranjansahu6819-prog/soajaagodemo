"""Who may read, report, post and reply in Voices (task 3.8). Mirrors communityAccess() in
src/member/communityAccess.ts, level by level, and adds the server-side limits.

    visitor           not signed in (or not a member)       read only
    not-soa           signed in, not an SOA student         read and report
    needs-disclaimer  SOA student, has not agreed yet       read and report
    needs-profile     agreed, but registration no., phone or photo missing
    pending           profile done, not trusted yet (no vouch, or fewer than 2 verified activities)
    revoked           trust was taken away                  read and report
    muted             an admin removed their post and muted them  read, report and vote
    trusted           may post and reply                    3 posts + 20 replies a day

The main admin is the root of the chain, so they are always `trusted` with the bigger limits
(10 posts + 100 replies) and skip the steps. They still need a member profile to be an author.
"""
from django.db import transaction
from django.db.models import F
from django.utils import timezone

from apps.accounts.models import User, Role
from apps.impact.services import events_attended

from . import trust as T
from .models import DailyUsage, Mute
from .rules import MIN_OFFLINE_ACTIVITIES, PHONE, REG_NO, is_soa_student

VISITOR, NOT_SOA, NEEDS_DISCLAIMER, NEEDS_PROFILE, PENDING, REVOKED, MUTED, TRUSTED = (
    "visitor", "not-soa", "needs-disclaimer", "needs-profile", "pending", "revoked", "muted", "trusted")

LIMITS = {"member": {"posts": 3, "replies": 20}, "admin": {"posts": 10, "replies": 100}}

# What the member is told when posting is closed to them (the frontend shows these in its panel and toasts)
DENIED = {
    VISITOR: "Sign in to take part.",
    NOT_SOA: "Posting and replying are for SOA students in the JAAGO club. You can still read and report.",
    NEEDS_DISCLAIMER: "Read and accept the Voices disclaimer first.",
    NEEDS_PROFILE: "Finish your profile first: add your SOA registration number, phone number and a profile photo.",
    PENDING: "Finish the steps in \"Unlock posting\" at the top of Voices.",
    REVOKED: "Your Voices access was removed. You can still read and report.",
    MUTED: "You are muted from Jaago Voices. You can still read and report.",
}


class AccessDenied(Exception):
    def __init__(self, message, status=403):
        super().__init__(message)
        self.message, self.status = message, status


def is_admin(user) -> bool:
    return user.role == Role.MAIN_ADMIN


def missing_for(member) -> list:
    """Profile items Voices needs (same words as the frontend's missingFor)."""
    missing = []
    if not REG_NO.match(member.reg_no or ""):
        missing.append("SOA registration number")
    if not PHONE.match(member.mobile or ""):
        missing.append("Phone number")
    if not member.avatar:
        missing.append("Profile photo")
    return missing


def usage_today(member) -> dict:
    row = DailyUsage.objects.filter(member=member, day=timezone.localdate()).first()
    return {"posts": row.posts if row else 0, "replies": row.replies if row else 0}


def visitor_access() -> dict:
    return {"level": VISITOR, "isAdmin": False, "canReport": False, "canPost": False, "canReply": False,
            "missing": [], "limits": LIMITS["member"], "usage": {"posts": 0, "replies": 0},
            "postsLeft": 0, "repliesLeft": 0, "steps": None, "trust": None, "reason": DENIED[VISITOR]}


def evaluate(user, member) -> dict:
    """The member's access right now. Four small queries, so it is safe to call on every post."""
    admin = is_admin(user)
    limits = LIMITS["admin" if admin else "member"]
    usage = usage_today(member)
    base = {"isAdmin": admin, "limits": limits, "usage": usage,
            "postsLeft": max(0, limits["posts"] - usage["posts"]), "repliesLeft": max(0, limits["replies"] - usage["replies"]),
            "missing": [], "canReport": True, "canPost": False, "canReply": False, "steps": None, "trust": None, "reason": ""}

    def done(level, **over):
        out = {**base, "level": level, **over}
        out["reason"] = out["reason"] or ("" if level == TRUSTED else DENIED[level])
        return out

    if admin:
        return done(TRUSTED, canPost=True, canReply=True)
    if Mute.objects.filter(member=member, lifted_at__isnull=True).exists():  # set by "Remove & Mute"; overrides every step
        return done(MUTED)
    if not is_soa_student(member):
        return done(NOT_SOA)

    disclaimer = T.disclaimer_status(member)["accepted"]
    missing = missing_for(member)
    offline = events_attended(member)
    trust = T.my_trust(member)
    steps = {  # the "Unlock posting" panel: which steps are left
        "disclaimer": disclaimer,
        "profile": {"done": not missing, "missing": missing},
        "activities": {"done": offline, "needed": MIN_OFFLINE_ACTIVITIES, "ok": offline >= MIN_OFFLINE_ACTIVITIES},
        "vouch": trust["status"] in (T.PENDING, T.TRUSTED),
    }
    info = {"steps": steps, "missing": missing, "trust": {"status": trust["status"], "vouchedBy": trust["vouchedBy"]}}
    if not disclaimer:  # the disclaimer comes first, as in the frontend
        return done(NEEDS_DISCLAIMER, **info)
    if missing:
        return done(NEEDS_PROFILE, **info)
    if trust["status"] == T.REVOKED:
        return done(REVOKED, **info)
    if trust["status"] == T.TRUSTED:
        return done(TRUSTED, canPost=True, canReply=True, **info)
    return done(PENDING, **info)


def require(access, action) -> None:
    """Raises AccessDenied unless the member may `post` or `reply` right now."""
    if not (access["canPost"] if action == "post" else access["canReply"]):
        raise AccessDenied(access["reason"] or DENIED[access["level"]])


def take_slot(member, kind, limit) -> None:
    """Uses one of today's posts or replies. Atomic, so two taps at once cannot go past the limit.
    Call it inside the same transaction as the insert: if the insert fails, the slot is given back."""
    with transaction.atomic():
        row, _ = DailyUsage.objects.get_or_create(member=member, day=timezone.localdate())
        used = DailyUsage.objects.filter(pk=row.pk, **{f"{kind}__lt": limit}).update(**{kind: F(kind) + 1})
    if not used:
        raise AccessDenied(f"Daily limit reached — {limit} {kind} per day. It resets at midnight.", 429)
