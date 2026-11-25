"""Task 1.8 — the main admin's members directory: search, filter, paginate, promote to leader, disable.
No HTTP here.

SPEED AT 100,000 ROWS. Every search branch is a prefix match on a column that has a prefix-capable index
(see MemberProfile.Meta / User.Meta), or an indexed exact match — never a substring scan:

    "JG-2026-00"  -> jaago_id   LIKE 'JG-2026-00%'    (memberprofile_jaago_prefix_idx)
    "2301010042"  -> reg_no     LIKE '2301010042%'    (memberprofile_regno_prefix_idx; letters and digits, one digit at least)
    "asha@exa"    -> user.email LIKE 'asha@exa%'      (user_email_prefix_idx)
    "asha r"      -> name_search LIKE 'asha r%'       (memberprofile_name_prefix_idx; lower-cased copy)

Names therefore match from the START of the name. Filters (semester, type, leader, status) combine with
search. Order is newest first by primary key, and pages come with NO COUNT (a COUNT(*) over the whole
table is exactly what the plan forbids): the response says `hasNext` instead of a total.
"""
from django.db import transaction
from rest_framework.exceptions import NotFound, ValidationError

from apps.audit.services import log_action

from .models import MemberProfile
from .sessions import revoke_all_refresh_tokens

MIN_QUERY, MAX_QUERY = 2, 100
MAX_PAGE = 1000  # deep OFFSETs get slow; narrow the search instead


def directory_queryset(*, q="", semester=None, member_type="", leader=None, active=None):
    qs = MemberProfile.objects.select_related("user").order_by("-id")
    q = (q or "").strip()
    if q:
        if len(q) < MIN_QUERY:
            raise ValidationError({"q": [f"Type at least {MIN_QUERY} characters to search."]})
        if len(q) > MAX_QUERY:
            raise ValidationError({"q": [f"The search text can be at most {MAX_QUERY} characters."]})
        if q.upper().startswith("JG-"):
            qs = qs.filter(jaago_id__startswith=q.upper())
        elif q.isascii() and q.isalnum() and any(c.isdigit() for c in q):
            qs = qs.filter(reg_no__startswith=q.upper())  # registration numbers: letters and digits, stored upper case
        elif "@" in q:
            qs = qs.filter(user__email__startswith=q.lower())
        else:
            qs = qs.filter(name_search__startswith=q.lower())
    if semester is not None:
        qs = qs.filter(semester=semester)
    if member_type:
        qs = qs.filter(member_type=member_type)
    if leader is not None:
        qs = qs.filter(is_leader=leader)
    if active is not None:
        qs = qs.filter(user__is_active=active)
    return qs


def get_member(pk: int) -> MemberProfile:
    profile = MemberProfile.objects.select_related("user").filter(pk=pk).first()
    if profile is None:
        raise NotFound("Member not found.")
    return profile


def set_leader(actor, pk: int, is_leader: bool, request=None) -> MemberProfile:
    with transaction.atomic():
        profile = get_member(pk)
        if profile.is_leader != is_leader:
            profile.is_leader = is_leader
            profile.save(update_fields=["is_leader", "updated_at"])
            log_action(actor, "member.promote_leader" if is_leader else "member.demote_leader", profile, request=request)
    return profile


def set_member_active(actor, pk: int, active: bool, request=None) -> MemberProfile:
    with transaction.atomic():
        profile = get_member(pk)
        user = profile.user
        if user.is_active != active:
            user.is_active = active
            user.save(update_fields=["is_active"])
            if not active:
                revoke_all_refresh_tokens(user)  # a disabled member is signed out everywhere
            log_action(actor, "member.enable" if active else "member.disable", profile, request=request)
    return profile
