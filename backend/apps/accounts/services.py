"""Task 1.3 / 1.4 — account business logic (no HTTP here, so other apps and tests can call it)."""
from django.core.exceptions import ValidationError
from django.core.files.base import ContentFile
from django.db import IntegrityError, transaction
from django.utils import timezone

from .api_errors import EmailAlreadyInUse, LoginRefused
from .google import GoogleClaims
from .models import GoogleIdentity, JaagoIdSequence, MemberProfile, Role, User


# --------------------------------------------------------------------------- Task 1.3
def next_jaago_id() -> str:
    """Issue the next JAAGO ID of the current year: JG-2026-0001, JG-2026-0002, ...

    Safe under concurrency: the year's counter row is locked (SELECT ... FOR UPDATE on PostgreSQL)
    until the surrounding transaction ends, so two simultaneous registrations are serialised and
    can never receive the same number. If the profile insert later fails the transaction rolls
    back and the number is not consumed. The UNIQUE constraint on jaago_id is the last defence.
    """
    year = timezone.localdate().year
    with transaction.atomic():
        JaagoIdSequence.objects.get_or_create(year=year)  # first ID of a year: a racing insert is absorbed
        sequence = JaagoIdSequence.objects.select_for_update().get(year=year)
        sequence.last_number += 1
        sequence.save(update_fields=["last_number"])
    return f"JG-{year}-{sequence.last_number:04d}"


def normalise_mobile(value: str) -> str:
    """'+91 98765-43210' -> '+919876543210' (spaces and dashes removed; the validator does the rest)."""
    return "".join(ch for ch in str(value) if ch not in " -").strip()


@transaction.atomic
def create_member_profile(user, *, name, semester, reg_no, mobile, college="", branch="", area="", skills=None,
                          member_type="", age=None, profession=""):
    """Create the profile (and its JAAGO ID) for a member. Used by onboarding (Task 1.6) and tests.

    Raises django.core.exceptions.ValidationError if anything is invalid or already taken.
    """
    profile = MemberProfile(
        user=user,
        jaago_id=next_jaago_id(),
        name=str(name).strip(),
        semester=semester,
        reg_no=str(reg_no).strip().upper(),
        mobile=normalise_mobile(mobile),
        college=str(college).strip(),
        branch=str(branch).strip(),
        area=str(area).strip(),
        member_type=member_type,
        age=age,
        profession=str(profession).strip(),
        # Preserve the caller's type so validate_skills can reject strings and other
        # non-list values instead of silently coercing them into a list of items.
        skills=[] if skills is None else skills,
    )
    profile.full_clean()
    profile.save()
    return profile


def set_avatar(profile: MemberProfile, jpeg_bytes: bytes) -> None:
    """Store already-validated avatar bytes (avatars.normalise_avatar) under a random name."""
    old_name = profile.avatar.name
    profile.avatar.save("avatar.jpg", ContentFile(jpeg_bytes), save=False)  # upload_to picks the random name
    profile.save(update_fields=["avatar", "updated_at"])
    _delete_stored_file(profile, old_name)


def remove_avatar(profile: MemberProfile) -> None:
    old_name = profile.avatar.name
    profile.avatar = ""
    profile.save(update_fields=["avatar", "updated_at"])
    _delete_stored_file(profile, old_name)


def _delete_stored_file(profile: MemberProfile, name: str) -> None:
    if name and name != profile.avatar.name:
        try:
            profile.avatar.storage.delete(name)
        except Exception:  # an orphaned old file is harmless; it must never fail the request
            pass


def can_view_private_profile(viewer, profile: MemberProfile) -> bool:
    """The ONE rule for a member's private profile (regNo, mobile, email): the owner, or an active MAIN
    admin. Local admins (attendance, events) never see it through the general profile API; their own
    features live in other apps and show only what they need."""
    if viewer is None or not viewer.is_authenticated or not viewer.is_active:
        return False
    if viewer.pk == profile.user_id:
        return True
    return viewer.role == Role.MAIN_ADMIN


# --------------------------------------------------------------------------- Task 1.4
def sign_in_with_google(claims: GoogleClaims) -> tuple[User, bool]:
    """Resolve verified Google claims to a member account. Returns (user, created).

    Matching is by Google's `sub`. An account is NEVER matched on e-mail alone:
      * known sub                      -> that member signs in (disabled or non-member: refused)
      * unknown sub, e-mail is unused  -> a new member account is created (needs onboarding)
      * unknown sub, e-mail is in use  -> refused: an admin account can never be reached through
                                          Google, and an existing account is not taken over by
                                          whoever happens to control a same-address Google login
    """
    identity = _identity_for(claims.sub)
    if identity is not None:
        return _checked_member(identity.user), False

    existing = User.objects.filter(email__iexact=claims.email).first()
    if existing is not None:
        if existing.role != Role.MEMBER:
            raise LoginRefused("Admin accounts cannot sign in with Google.")
        raise EmailAlreadyInUse()

    try:
        with transaction.atomic():
            user = User.objects.create_user(claims.email, None, role=Role.MEMBER)  # no password at all
            GoogleIdentity.objects.create(user=user, sub=claims.sub, name=claims.name)
    except (IntegrityError, ValidationError):
        # Two first sign-ins raced, or the address was taken a moment ago: look again.
        identity = _identity_for(claims.sub)
        if identity is not None:
            return _checked_member(identity.user), False
        raise EmailAlreadyInUse() from None
    return user, True


def _identity_for(sub: str):
    return GoogleIdentity.objects.select_related("user").filter(sub=sub).first()


def _checked_member(user: User) -> User:
    if user.role != Role.MEMBER:
        raise LoginRefused("Admin accounts cannot sign in with Google.")
    if not user.is_active:
        raise LoginRefused("This account has been disabled.")
    return user
