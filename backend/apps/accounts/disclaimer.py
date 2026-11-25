"""Task 1.10 — disclaimer acceptance (work plan v3 §6). No HTTP here.

A member accepts the three boxes (guidelines, privacy policy, records are kept) for a VERSION of the
disclaimer. Acceptance is stored once per version per member; raising settings.DISCLAIMER_CURRENT_VERSION
means everyone has to accept again. The disclaimer's wording is not kept in the backend.

Other apps (Voices access, Task 3.8) should call has_accepted_current(user), not import the model.
"""
from django.conf import settings
from django.core.exceptions import ImproperlyConfigured
from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import transaction
from rest_framework.exceptions import ValidationError

from apps.audit.services import log_action

from .models import DisclaimerAcceptance, MemberProfile, Role

STALE_VERSION_MESSAGE = "This version of the disclaimer is out of date. Please reload and read the latest version."
_UNIQUE_CODES = {"unique", "unique_together"}


def current_version() -> int:
    """The version members must accept now. A misconfigured value fails loudly rather than accepting anything."""
    version = getattr(settings, "DISCLAIMER_CURRENT_VERSION", None)
    if type(version) is not int or version < 1:
        raise ImproperlyConfigured("DISCLAIMER_CURRENT_VERSION must be a whole number of 1 or more.")
    return version


def has_accepted_current(user) -> bool:
    """True for an active member who has accepted the CURRENT version of the disclaimer."""
    if user is None or not getattr(user, "is_authenticated", False) or not user.is_active:
        return False
    if user.role != Role.MEMBER:
        return False
    return DisclaimerAcceptance.objects.filter(member__user_id=user.pk, version=current_version()).exists()


def current_acceptance(profile: MemberProfile):
    """The member's acceptance of the current version, or None."""
    return DisclaimerAcceptance.objects.filter(member=profile, version=current_version()).first()


def _get_or_create(profile, version):
    """get_or_create the acceptance: returns (row, created). A request that loses a race to another request
    of the same member gets the winner's row (validation reports a unique error; Django's get_or_create only
    absorbs IntegrityError). Any other validation error is not masked."""
    try:
        return DisclaimerAcceptance.objects.get_or_create(
            member=profile, version=version,
            defaults={"guidelines": True, "privacy_policy": True, "records_kept": True},
        )
    except DjangoValidationError as exc:
        errors = [e for group in getattr(exc, "error_dict", {}).values() for e in group]
        existing = (
            DisclaimerAcceptance.objects.filter(member=profile, version=version).first()
            if errors and all(e.code in _UNIQUE_CODES for e in errors) else None
        )
        if existing is None:
            raise
        return existing, False


def accept(profile: MemberProfile, version, request=None):
    """Record that `profile` accepted all three boxes of `version`. Returns (acceptance, created).

    `version` must be the current one (stale and unknown versions are a 400). The caller has already
    checked that all three boxes were true. The time is the server's. A repeat returns the original row.
    """
    if version != current_version():
        raise ValidationError({"version": [STALE_VERSION_MESSAGE]})
    with transaction.atomic():
        acceptance, created = _get_or_create(profile, version)
        if created:
            log_action(profile.user, "disclaimer.accept", profile, request=request, extra={"version": version})
    return acceptance, created
