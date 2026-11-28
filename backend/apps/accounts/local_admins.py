"""Task 1.7 — the main admin's management of local admins. No HTTP here; every write is audited in the
same transaction (work plan v3 §3).

Rules: only accounts with role local_admin are ever touched (never a main admin or a member), and a
SOFT-removed account (AdminProfile.removed_at set) behaves as if it did not exist: hidden from the list,
404 for every action, never re-enabled. The account row and everything pointing at it stay.
"""
from django.conf import settings
from django.core.exceptions import ValidationError
from django.db import IntegrityError, transaction
from django.db.models import Q
from django.utils import timezone
from rest_framework.exceptions import NotFound

from apps.audit.services import log_action

from .admin_auth import generate_temporary_password
from .api_errors import LocalAdminEmailInUse
from .models import AdminProfile, Role, User
from .sessions import revoke_all_refresh_tokens


def visible_local_admins():
    """Local admins that are not removed, newest first."""
    return (
        User.objects.filter(role=Role.LOCAL_ADMIN)
        .filter(Q(admin_profile__isnull=True) | Q(admin_profile__removed_at__isnull=True))
        .select_related("admin_profile")
        .order_by("-id")
    )


def get_local_admin(pk: int) -> User:
    user = visible_local_admins().filter(pk=pk).first()
    if user is None:
        raise NotFound("Local admin not found.")
    return user


def create_local_admin(actor, *, name: str, email: str, team: str, request=None):
    """Appoint a local admin. Returns (user, temporary_password). With e-mailed one-time passwords (the normal
    setting) the account has NO password and the second value is None. With ADMIN_PASSWORD_LOGIN_ENABLED a
    temporary password is made; it is shown once, by the caller, and stored only as a hash."""
    password = generate_temporary_password() if settings.ADMIN_PASSWORD_LOGIN_ENABLED else None
    try:
        with transaction.atomic():
            user = User.objects.create_user(
                email, password, role=Role.LOCAL_ADMIN, team=team, must_change_password=password is not None
            )
            AdminProfile.objects.create(user=user, name=name, created_by=actor)
            log_action(actor, "local_admin.create", user, request=request, extra={"team": team})
    except ValidationError as exc:  # the serializer already checked the format, so this is "e-mail taken"
        if "email" in getattr(exc, "error_dict", {}):
            raise LocalAdminEmailInUse() from None
        raise
    except IntegrityError:
        raise LocalAdminEmailInUse() from None
    return user, password


def disable_local_admin(actor, pk: int, request=None) -> User:
    with transaction.atomic():
        user = get_local_admin(pk)
        user.is_active = False
        user.save(update_fields=["is_active"])
        revoke_all_refresh_tokens(user)  # signed-in sessions end now; access tokens fail the active check
        log_action(actor, "local_admin.disable", user, request=request)
    return user


def enable_local_admin(actor, pk: int, request=None) -> User:
    with transaction.atomic():
        user = get_local_admin(pk)
        user.is_active = True
        user.save(update_fields=["is_active"])
        log_action(actor, "local_admin.enable", user, request=request)
    return user


def unlock_local_admin(actor, pk: int, request=None) -> User:
    with transaction.atomic():
        user = get_local_admin(pk)
        user.failed_login_count = 0
        user.locked_until = None
        user.save(update_fields=["failed_login_count", "locked_until"])
        log_action(actor, "local_admin.unlock", user, request=request)
    return user


def remove_local_admin(actor, pk: int, request=None) -> User:
    """Soft removal: disable, mark removed, end every session. Nothing is deleted."""
    with transaction.atomic():
        user = get_local_admin(pk)
        profile, _ = AdminProfile.objects.get_or_create(user=user)
        profile.removed_at = timezone.now()
        profile.save(update_fields=["removed_at"])
        user.is_active = False
        user.save(update_fields=["is_active"])
        revoke_all_refresh_tokens(user)
        log_action(actor, "local_admin.remove", user, request=request)
    return user
