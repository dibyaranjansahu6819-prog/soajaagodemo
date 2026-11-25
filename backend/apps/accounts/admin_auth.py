"""Task 1.7 — admin sign-in (email + password + captcha), lockout, and password change. No HTTP here.

LOCKOUT. ADMIN_LOGIN_MAX_FAILURES (5) consecutive wrong passwords for one ACCOUNT lock it for
ADMIN_LOCKOUT_MINUTES (15). The state lives on the User row (failed_login_count, locked_until), so it
survives restarts and is shared by every app server. A success resets it; the main admin can unlock a
local admin early (apps/accounts/local_admins.py). A lock expires by itself, so an attacker cannot lock
the main admin out for good.

NO ENUMERATION. A wrong password, an unknown e-mail, a member e-mail, a disabled / removed account and a
locked account all end in the same AdminLoginFailed. A password hash is checked in every one of those
cases (a dummy hash for unknown accounts), so timing does not tell them apart either. The reason is
written to the audit log only.
"""
import logging
import secrets
import string
from datetime import timedelta

from django.conf import settings
from django.contrib.auth.hashers import check_password, make_password
from django.db import transaction
from django.utils import timezone

from apps.audit.services import log_action

from .models import Role, User
from .sessions import revoke_all_refresh_tokens

logger = logging.getLogger(__name__)

_DUMMY_HASH = None


class AdminLoginFailed(Exception):
    """Generic: the credentials were not accepted (the caller answers one 401 message)."""


class AccountLocked(Exception):
    """Raised by change_password when its own wrong-password attempts lock the account."""


def _burn_hash(password: str) -> None:
    """Spend the time of one password check without a real account."""
    global _DUMMY_HASH
    if _DUMMY_HASH is None:
        _DUMMY_HASH = make_password("not-a-real-password")
    check_password(password, _DUMMY_HASH)


def is_locked(user, now=None) -> bool:
    return bool(user.locked_until and user.locked_until > (now or timezone.now()))


def register_failure(user, request=None, reason="wrong_password") -> bool:
    """Count one failed attempt atomically; lock the account on the Nth. Returns True if it just locked."""
    limit = settings.ADMIN_LOGIN_MAX_FAILURES
    with transaction.atomic():
        fresh = User.objects.select_for_update().get(pk=user.pk)
        fresh.failed_login_count += 1
        locked = fresh.failed_login_count >= limit
        if locked:
            fresh.locked_until = timezone.now() + timedelta(minutes=settings.ADMIN_LOCKOUT_MINUTES)
            fresh.failed_login_count = 0  # a fresh allowance once the lock has run out
        fresh.save(update_fields=["failed_login_count", "locked_until"])
        log_action(None, "auth.admin_login_failed", fresh, request=request, extra={"reason": reason})
        if locked:
            log_action(None, "auth.admin_locked", fresh, request=request,
                       extra={"minutes": settings.ADMIN_LOCKOUT_MINUTES})
    user.failed_login_count, user.locked_until = fresh.failed_login_count, fresh.locked_until
    return locked


def reset_failures(user) -> None:
    if user.failed_login_count or user.locked_until:
        User.objects.filter(pk=user.pk).update(failed_login_count=0, locked_until=None)
        user.failed_login_count, user.locked_until = 0, None


def authenticate_admin(email: str, password: str, request=None) -> User:
    """Return the admin User for correct credentials, else raise AdminLoginFailed (and record why)."""
    email = (email or "").strip().lower()
    user = User.objects.filter(email=email).exclude(role=Role.MEMBER).first()

    if user is None:
        _burn_hash(password)
        log_action(None, "auth.admin_login_failed", None, request=request, extra={"reason": "unknown_account"})
        raise AdminLoginFailed()

    locked = is_locked(user)
    password_ok = user.check_password(password)  # always evaluated, even for a locked account

    if locked:
        log_action(None, "auth.admin_login_blocked", user, request=request, extra={"reason": "locked"})
        raise AdminLoginFailed()
    if not password_ok:
        register_failure(user, request)
        raise AdminLoginFailed()
    if not user.is_active:  # disabled or removed: right password, still refused, nothing counted
        log_action(None, "auth.admin_login_failed", user, request=request, extra={"reason": "disabled"})
        raise AdminLoginFailed()

    reset_failures(user)
    return user


def change_password(user, current_password: str, new_password: str, request=None) -> bool:
    """Set a new password after checking the current one. Returns False if the current one is wrong.

    A wrong current password counts toward the lockout like a failed login; reaching the limit locks
    the account, kills its sessions and raises AccountLocked. On success the temporary-password flag is
    cleared, the failure counter reset and every older refresh token revoked (the caller then issues a
    fresh session).
    """
    if not user.check_password(current_password):
        if register_failure(user, request, reason="wrong_current_password"):
            revoke_all_refresh_tokens(user)
            raise AccountLocked()
        return False
    with transaction.atomic():
        user.set_password(new_password)
        user.must_change_password = False
        user.failed_login_count = 0
        user.locked_until = None
        user.save(update_fields=["password", "must_change_password", "failed_login_count", "locked_until"])
        revoke_all_refresh_tokens(user)
        log_action(user, "auth.admin_password_changed", user, request=request)  # never the passwords
    return True


_ALPHABET = string.ascii_letters.translate(str.maketrans("", "", "lIO")) + "23456789"  # no look-alikes


def generate_temporary_password(length: int = 14) -> str:
    """A random password from a CSPRNG with at least one lower-case, upper-case and digit."""
    while True:
        value = "".join(secrets.choice(_ALPHABET) for _ in range(length))
        if any(c.islower() for c in value) and any(c.isupper() for c in value) and any(c.isdigit() for c in value):
            return value
