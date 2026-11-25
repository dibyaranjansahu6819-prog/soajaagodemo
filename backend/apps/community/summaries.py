"""What the admin's Members table shows for each member (task 3.14): semester badge, events attended,
verified hours, and Voices access (trusted or read only). Mirrors the Members tab in AdminDashboard.tsx.

One bulk call for a whole page of members, never one query per row. Person 1's members directory calls
`member_summaries()` for the members it is about to show (or the frontend calls the endpoint with their IDs).
"""
from django.db.models import Count, DecimalField, Q, Sum, Value
from django.db.models.functions import Coalesce

from apps.accounts import disclaimer as D
from apps.accounts.models import DisclaimerAcceptance, MemberProfile, Role
from apps.impact.badges import badge_for
from apps.impact.models import Contribution

from . import access as A
from . import trust as T
from .models import Mute

MAX_IDS = 100


def level_for(member, *, admin, muted, disclaimer, trust_status) -> str:
    """The same decision access.evaluate() makes, from facts that can be gathered for many members at once.
    A test keeps the two in step."""
    if admin:
        return A.TRUSTED
    if muted:
        return A.MUTED
    if not A.is_soa_student(member):
        return A.NOT_SOA
    if not disclaimer:
        return A.NEEDS_DISCLAIMER
    if A.missing_for(member):
        return A.NEEDS_PROFILE
    if trust_status == T.REVOKED:
        return A.REVOKED
    if trust_status == T.TRUSTED:
        return A.TRUSTED
    return A.PENDING


def member_summaries(members) -> dict:
    """{member pk: summary} for the given members. About six queries however many members there are."""
    ids = [m.pk for m in members]
    members = list(MemberProfile.objects.filter(pk__in=ids).select_related("user"))
    verified = Q(status=Contribution.Status.VERIFIED)

    ledger = {r["member_id"]: r for r in (
        Contribution.objects.filter(verified, member_id__in=ids).values("member_id").annotate(
            hours=Coalesce(Sum("hours"), Value(0), output_field=DecimalField()),
            attended=Count("id", filter=Q(kind__in=[Contribution.Kind.MISSION, Contribution.Kind.EVENT])),
        ))}
    statuses = T.statuses_for(ids)
    agreed = set(DisclaimerAcceptance.objects.filter(member_id__in=ids, version=D.current_version()).values_list("member_id", flat=True))
    muted = set(Mute.objects.filter(member_id__in=ids, lifted_at__isnull=True).values_list("member_id", flat=True))

    out = {}
    for m in members:
        row = ledger.get(m.pk)
        level = level_for(m, admin=m.user.role == Role.MAIN_ADMIN, muted=m.pk in muted, disclaimer=m.pk in agreed,
                          trust_status=statuses.get(m.pk, T.NONE))
        badge = badge_for(m.semester, m.joined_at)
        out[m.pk] = {
            "jaagoId": m.jaago_id, "name": m.name,
            "badge": {"name": badge["name"], "semester": badge["semester"]},
            "eventsAttended": row["attended"] if row else 0,  # verified missions and events, as the member's own dashboard counts
            "verifiedHours": float(row["hours"]) if row else 0.0,
            "voices": "trusted" if level == A.TRUSTED else "read only",
            "voicesLevel": level,
            "trust": statuses.get(m.pk, T.NONE),
        }
    return out
