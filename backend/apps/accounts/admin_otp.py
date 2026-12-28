"""Admin sign-in by an e-mailed one-time password. No HTTP here; the views are in admin_views.py.

Admins have NO fixed password. To sign in, an admin asks for a password (request_code): the server e-mails a random
one that works ONCE and expires after ADMIN_CODE_MINUTES. They then send it back (verify_code) and get a session.

Rules:
* the code is 10 random characters from an alphabet without look-alikes (about 50 bits), made by `secrets`;
* only a keyed hash (HMAC-SHA256 with SECRET_KEY) is stored, never the code, and the code is never logged;
* a newer code replaces an older one; a used, expired or cancelled code is dead;
* ADMIN_CODE_MAX_TRIES wrong guesses cancel that code (the attacker must ask for a new one, and an account can be
  asked for ADMIN_CODE_REQUESTS_PER_HOUR codes an hour, so guessing is hopeless and an inbox cannot be flooded);
* NO ENUMERATION: request_code answers the same whether the e-mail belongs to an admin or not (the reason is in the
  audit log only), and every verify failure is one AdminLoginFailed;
* wrong guesses never lock an account (that would let anyone lock the main admin out); they only burn the code.
"""
import hashlib
import hmac
import logging
import secrets
from datetime import timedelta

from django.conf import settings
from django.core.exceptions import ValidationError
from django.core.mail import send_mail
from django.db import IntegrityError, transaction
from django.utils import timezone

from apps.audit.services import log_action

from .admin_auth import AdminLoginFailed, is_locked, reset_failures
from .models import AdminLoginCode, AdminProfile, Role, User

logger = logging.getLogger(__name__)

_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"  # 32 characters; no 0 O 1 I
CODE_LENGTH = 10


# --------------------------------------------------------------------------- small helpers
def hash_secret(purpose: str, value: str) -> str:
    """Keyed hash of a code or token. `purpose` keeps a sign-in code from ever matching a change-of-email code."""
    return hmac.new(settings.SECRET_KEY.encode(), f"{purpose}:{value}".encode(), hashlib.sha256).hexdigest()


def new_code() -> str:
    return "".join(secrets.choice(_ALPHABET) for _ in range(CODE_LENGTH))


def normalise_code(raw: str) -> str:
    """What the admin typed, without spaces or dashes, upper-cased (so 'k7qm4-xp92d' works)."""
    return "".join(ch for ch in (raw or "").upper() if ch.isalnum())


def pretty_code(code: str) -> str:
    return f"{code[:5]}-{code[5:]}"


def code_matches(purpose: str, typed: str, stored_hash: str) -> bool:
    given = normalise_code(typed)
    return len(given) == CODE_LENGTH and hmac.compare_digest(hash_secret(purpose, given), stored_hash)


def send_email(to: str, subject: str, body: str) -> bool:
    """Send one plain-text e-mail. Never raises: a mail outage must not become a 500 that reveals anything."""
    try:
        send_mail(subject, body, settings.DEFAULT_FROM_EMAIL, [to], fail_silently=False)
        return True
    except Exception:  # noqa: BLE001 - SMTP, DNS, TLS and timeouts all end here
        logger.exception("Could not send an e-mail (subject %r)", subject)
        return False


# --------------------------------------------------------------------------- who is an admin
def find_admin(email: str):
    """The admin (main or local) with this e-mail, or None. A removed local admin counts as not existing."""
    email = (email or "").strip().lower()
    if not email:
        return None
    user = User.objects.filter(email=email).exclude(role=Role.MEMBER).select_related("admin_profile").first()
    if user is None:
        return None
    profile = getattr(user, "admin_profile", None)
    if profile is not None and profile.removed_at:
        return None
    return user


def ensure_main_admin():
    """Create the first main admin from MAIN_ADMIN_EMAIL (no password) when no ACTIVE main admin exists.

    Never touches an existing account and never makes a second main admin while one is active, so changing the
    e-mail in .env later cannot hand a main-admin account to someone else. Returns the new user or None.
    """
    email = settings.MAIN_ADMIN_EMAIL
    if not email or User.objects.filter(role=Role.MAIN_ADMIN, is_active=True).exists():
        return None
    try:
        with transaction.atomic():
            user = User.objects.create_user(email, None, role=Role.MAIN_ADMIN, team=None)
            AdminProfile.objects.create(user=user, name=settings.MAIN_ADMIN_NAME)
            log_action(None, "admin.main_admin_created", user, extra={"source": "MAIN_ADMIN_EMAIL"})
    except (ValidationError, IntegrityError):
        logger.warning("MAIN_ADMIN_EMAIL could not be used: that e-mail already belongs to another account.")
        return None
    return user


# --------------------------------------------------------------------------- ask for a password
def _issue(user) -> str:
    """Make a fresh code for `user` (older unused ones die) and return it. The caller e-mails it."""
    now = timezone.now()
    code = new_code()
    with transaction.atomic():
        AdminLoginCode.objects.filter(user=user, used_at__isnull=True).update(used_at=now)
        AdminLoginCode.objects.create(
            user=user,
            code_hash=hash_secret("login", code),
            expires_at=now + timedelta(minutes=settings.ADMIN_CODE_MINUTES),
        )
    return code


def _mail_code(user, code: str) -> bool:
    minutes = settings.ADMIN_CODE_MINUTES
    body = (
        f"Your SOA JAAGO admin sign-in password is:\n\n    {pretty_code(code)}\n\n"
        f"It works once and expires in {minutes} minutes. Type it on the sign-in page (dashes and spaces do not matter).\n\n"
        "If you did not ask to sign in, ignore this e-mail: nobody can sign in without it. "
        "Never share this password with anyone."
    )
    return send_email(user.email, "Your SOA JAAGO admin sign-in password", body)


def request_code(email: str, request=None) -> None:
    """E-mail a one-time password to the admin with this e-mail, if there is one. Always returns None."""
    from . import admin_email_change  # late import: it uses this module's helpers

    email = (email or "").strip().lower()
    admin_email_change.apply_due_for(email)  # a waiting e-mail change may take effect now
    user = find_admin(email)
    if user is None and email and email == settings.MAIN_ADMIN_EMAIL:
        ensure_main_admin()
        user = find_admin(email)
    if user is None:
        log_action(None, "auth.admin_code_refused", None, request=request, extra={"reason": "unknown_account"})
        return
    if not user.is_active:
        log_action(None, "auth.admin_code_refused", user, request=request, extra={"reason": "disabled"})
        return
    if is_locked(user):
        log_action(None, "auth.admin_code_refused", user, request=request, extra={"reason": "locked"})
        return
    recent = AdminLoginCode.objects.filter(user=user, created_at__gte=timezone.now() - timedelta(hours=1)).count()
    if recent >= settings.ADMIN_CODE_REQUESTS_PER_HOUR:
        log_action(None, "auth.admin_code_refused", user, request=request, extra={"reason": "too_many_requests"})
        return
    code = _issue(user)
    log_action(None, "auth.admin_code_sent", user, request=request)  # never the code
    if settings.DEBUG and settings.ADMIN_PRINT_LOGIN_CODES:
        print(f"[admin sign-in] One-time code: {pretty_code(code)}", flush=True)
    if not _mail_code(user, code):
        log_action(None, "auth.admin_code_email_failed", user, request=request)


def issue_emergency_code(email: str):
    """For `manage.py issue_admin_code`: a code for an admin whose e-mail is not arriving. Ignores the hourly limit.
    Returns (user, code); raises ValueError when there is no such admin. Audited."""
    user = find_admin(email)
    if user is None or not user.is_active:
        raise ValueError("There is no active admin with that e-mail.")
    code = _issue(user)
    log_action(None, "auth.admin_code_emergency", user)
    return user, code


# --------------------------------------------------------------------------- sign in with it
def verify_code(email: str, typed: str, request=None) -> User:
    """Return the admin for a correct, unused, unexpired code, else raise AdminLoginFailed (reason audited)."""
    from . import admin_email_change

    email = (email or "").strip().lower()
    admin_email_change.apply_due_for(email)
    user = find_admin(email)
    if user is None:
        log_action(None, "auth.admin_login_failed", None, request=request, extra={"reason": "unknown_account"})
        raise AdminLoginFailed()
    if not user.is_active:
        log_action(None, "auth.admin_login_failed", user, request=request, extra={"reason": "disabled"})
        raise AdminLoginFailed()
    if is_locked(user):
        log_action(None, "auth.admin_login_blocked", user, request=request, extra={"reason": "locked"})
        raise AdminLoginFailed()

    now = timezone.now()
    reason = None
    with transaction.atomic():
        row = (
            AdminLoginCode.objects.select_for_update()
            .filter(user=user, used_at__isnull=True, expires_at__gt=now)
            .order_by("-id")
            .first()
        )
        if row is None:
            reason = "no_valid_code"
        elif code_matches("login", typed, row.code_hash):
            row.used_at = now
            row.save(update_fields=["used_at"])
        else:
            row.tries += 1
            if row.tries >= settings.ADMIN_CODE_MAX_TRIES:
                row.used_at = now  # used up: this code can never be tried again
            row.save(update_fields=["tries", "used_at"])
            reason = "wrong_code"
    if reason:  # raised outside the transaction so the wrong-guess count is kept
        log_action(None, "auth.admin_login_failed", user, request=request, extra={"reason": reason})
        raise AdminLoginFailed()
    reset_failures(user)
    return user
