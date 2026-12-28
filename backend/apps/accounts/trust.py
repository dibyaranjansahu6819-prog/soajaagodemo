"""Task 1.9 — the trust and vouch chain (work plan v3 §6). No HTTP here.

  * The main admin SEEDS founding trusted members by JAAGO ID (the IDs come from the request, never from code).
  * Only a TRUSTED member can vouch for another member, naming that member's JAAGO ID, registration number
    and a note. Every vouch is stored as a TrustRecord, so the chain from any trusted member always leads
    back to a main admin.
  * No revocation exists in v3: disabling a voucher never removes the records that depend on them.

Other apps (Voices access 3.8, moderation 3.9) should call is_trusted() and voucher_of(), not import the model.
"""
import re

from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import transaction
from rest_framework.exceptions import NotFound, PermissionDenied, ValidationError

from apps.audit.services import log_action

from .api_errors import AlreadyTrusted, NoSuchMember
from .models import JAAGO_ID_PATTERN, MemberProfile, Role, TrustRecord

MAX_SEED_BATCH = 100
MAX_CHAIN_DEPTH = 50  # far deeper than any real chain; a guard against corrupt data only
DEFAULT_SEED_NOTE = "Founding trusted member"
_JAAGO_ID = re.compile(JAAGO_ID_PATTERN)


class TrustChainBroken(Exception):
    """A trust chain that does not end at a main admin. Cannot happen through this module; raised so that
    corrupted data is reported loudly instead of being trusted."""


# --------------------------------------------------------------------------- reading (for other apps)
def is_trusted(user) -> bool:
    """True for an active member whose trust chain is intact and reaches a main admin.

    Having a record is not enough: if any link is missing, loops, points at someone who is not trusted, or
    ends at an account that is no longer a main admin, the member is NOT trusted. (Records written through
    the models and services cannot be like that; this protects against damage done outside them.)
    """
    if user is None or not getattr(user, "is_authenticated", False) or not user.is_active:
        return False
    if user.role != Role.MEMBER:
        return False
    return _chain_reaches_main_admin(user.pk)


def _chain_reaches_main_admin(user_id) -> bool:
    """Follow vouched_by from `user_id` (one small query per link, at most MAX_CHAIN_DEPTH)."""
    seen = set()
    for _ in range(MAX_CHAIN_DEPTH):
        row = (
            TrustRecord.objects.filter(member__user_id=user_id)
            .values_list("pk", "vouched_by_id", "vouched_by__role")
            .first()
        )
        if row is None:  # the voucher is not trusted (or the member has no record at all)
            return False
        record_id, voucher_id, voucher_role = row
        if record_id in seen:  # a loop
            return False
        seen.add(record_id)
        if voucher_role == Role.MAIN_ADMIN:
            return True
        user_id = voucher_id
    return False  # deeper than any real chain


def voucher_of(profile: MemberProfile):
    """The User who vouched for `profile` (a main admin for a founding member), or None if untrusted."""
    record = TrustRecord.objects.select_related("vouched_by").filter(member=profile).first()
    return record.vouched_by if record else None


def record_for_user(user):
    return TrustRecord.objects.select_related("member", "vouched_by").filter(member__user_id=user.pk).first()


def voucher_label(user) -> str:
    """A display name for a voucher: the member's name, or a plain label for a main admin."""
    if user.role == Role.MAIN_ADMIN:
        return "Main admin"
    profile = getattr(user, "member_profile", None)
    return profile.name if profile else ""


def chain_for(profile: MemberProfile):
    """The records from `profile` up to the main admin: ([record, ...], main_admin_user).

    Raises NotFound when the member is not trusted, and TrustChainBroken if the data is inconsistent.
    """
    record = TrustRecord.objects.select_related("member", "vouched_by").filter(member=profile).first()
    if record is None:
        raise NotFound("This member is not trusted.")
    records, seen = [], set()
    while True:
        if record.pk in seen or len(records) >= MAX_CHAIN_DEPTH:
            raise TrustChainBroken("The trust chain loops or is too deep.")
        seen.add(record.pk)
        records.append(record)
        voucher = record.vouched_by
        if voucher.role == Role.MAIN_ADMIN:
            return records, voucher
        record = record_for_user(voucher)
        if record is None:
            raise TrustChainBroken("A voucher in the chain is not trusted.")


def _create_record(member, vouched_by, note):
    """get_or_create a record for `member`: returns (record, created).

    If another request trusted the member between our check and our insert, the model's validation reports a
    unique-member error (Django's get_or_create only catches IntegrityError). That ONE case is turned into
    (existing_record, False), so callers answer 409 / skip. Any other validation error, or a unique error
    when no record exists, is not masked and propagates.
    """
    try:
        return TrustRecord.objects.get_or_create(member=member, defaults={"vouched_by": vouched_by, "note": note})
    except DjangoValidationError as exc:
        errors = getattr(exc, "error_dict", {})
        only_member_taken = set(errors) == {"member"} and all(e.code == "unique" for e in errors["member"])
        existing = TrustRecord.objects.filter(member=member).first() if only_member_taken else None
        if existing is None:
            raise
        return existing, False


# --------------------------------------------------------------------------- founding members
def normalise_jaago_id(value) -> str:
    return str(value).strip().upper()


def seed_founding(admin, jaago_ids, note="", request=None):
    """Make the members with these JAAGO IDs trusted, vouched by `admin` (a main admin).

    All-or-nothing: if any ID is malformed, unknown or belongs to a disabled member nothing is changed.
    Members who are already trusted are skipped. Returns (newly_trusted_profiles, skipped_jaago_ids).
    """
    if admin is None or getattr(admin, "role", None) != Role.MAIN_ADMIN or not admin.is_active:
        raise PermissionDenied()
    ids = list(dict.fromkeys(normalise_jaago_id(i) for i in jaago_ids))  # de-duplicated, order kept
    if not ids:
        raise ValidationError({"jaago_ids": ["Give at least one JAAGO ID."]})
    if len(ids) > MAX_SEED_BATCH:
        raise ValidationError({"jaago_ids": [f"At most {MAX_SEED_BATCH} JAAGO IDs per request."]})
    bad = [i for i in ids if not _JAAGO_ID.match(i)]
    if bad:
        raise ValidationError({"jaago_ids": [f"Not a valid JAAGO ID: {', '.join(bad[:10])}"]})
    note = (note or "").strip() or DEFAULT_SEED_NOTE

    created, skipped = [], []
    with transaction.atomic():
        profiles = {p.jaago_id: p for p in MemberProfile.objects.select_related("user").filter(jaago_id__in=ids)}
        unknown = [i for i in ids if i not in profiles]
        if unknown:
            raise ValidationError({"jaago_ids": [f"Unknown JAAGO ID: {', '.join(unknown[:10])}"]})
        disabled = [i for i in ids if not profiles[i].user.is_active]
        if disabled:
            raise ValidationError({"jaago_ids": [f"Disabled member: {', '.join(disabled[:10])}"]})
        for jaago_id in ids:
            profile = profiles[jaago_id]
            _, was_created = _create_record(profile, admin, note)
            if was_created:
                created.append(profile)
                log_action(admin, "trust.seed", profile, request=request)
            else:
                skipped.append(jaago_id)
    return created, skipped


# --------------------------------------------------------------------------- vouching
def vouch(voucher, jaago_id, reg_no, note, request=None) -> TrustRecord:
    """A trusted member vouches for another member, who must be identified by BOTH JAAGO ID and regNo.

    A wrong pair, an unknown member and a disabled member all give the same 404, so the endpoint cannot be
    used to find out which registration numbers exist. The registration number is never logged or returned.
    """
    if not is_trusted(voucher):
        raise PermissionDenied("Only trusted members can vouch for others.")
    # Person 3: a member whose Voices access was removed cannot vouch either (kept in apps.community, beside these
    # append-only records), and a member who was themselves vouched for (not a founding member) must clear the
    # same 2-verified-activity bar Voices posting uses before they can extend trust to someone else. Imported
    # here to avoid a circular import between the two apps.
    from apps.community.rules import MIN_OFFLINE_ACTIVITIES
    from apps.community.trust import is_trusted as voices_trusted, user_is_revoked

    if user_is_revoked(voucher):
        raise PermissionDenied("Your Voices access was removed, so you cannot vouch for others.")
    if not voices_trusted(voucher.member_profile):
        raise PermissionDenied(f"You can vouch for others once you have {MIN_OFFLINE_ACTIVITIES} QR-verified activities.")
    with transaction.atomic():
        target = (
            MemberProfile.objects.select_related("user")
            .filter(jaago_id=normalise_jaago_id(jaago_id), reg_no=str(reg_no).strip().upper())
            .first()
        )
        if target is None or not target.user.is_active:
            raise NoSuchMember()
        if target.user_id == voucher.pk:
            raise ValidationError({"jaago_id": ["You cannot vouch for yourself."]})
        record, created = _create_record(target, voucher, note.strip())
        if not created:
            raise AlreadyTrusted()
        log_action(voucher, "trust.vouch", target, request=request)
    return record
