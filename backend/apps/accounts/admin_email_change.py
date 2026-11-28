"""Changing an admin's sign-in e-mail, safely. No HTTP here; the views are in admin_views.py.

Because the e-mail inbox IS the admin's key, moving it is the riskiest thing an account can do. So:

 1. start    a signed-in admin names the new e-mail; a code goes to the NEW address (proves it is theirs);
 2. confirm  they type that code; the OLD address is told, with a "this was not me" link, and a waiting time starts
             (ADMIN_EMAIL_CHANGE_HOURS, 24 by default). The old address keeps working meanwhile;
 3. apply    when the waiting time is over the new e-mail takes over: every session is signed out, unused one-time
             passwords die, and both addresses are told. It happens the next time either address is used to sign in
             (or by `manage.py apply_admin_email_changes`), so no scheduler is needed;
 *  cancel   the link in the old address's e-mail (or the signed-in admin) stops the change; the link also signs the
             account out everywhere, because "this was not me" means someone else may hold a session.

Everything is audited. Codes and the cancel secret are stored only as keyed hashes.
"""
import secrets
from datetime import timedelta

from django.conf import settings
from django.db import transaction
from django.db.models import Q
from django.utils import timezone
from rest_framework.exceptions import ValidationError

from apps.audit.services import log_action

from .admin_otp import code_matches, hash_secret, new_code, pretty_code, send_email
from .api_errors import ServiceUnavailable
from .models import AdminEmailChange, AdminLoginCode, User
from .sessions import revoke_all_refresh_tokens


def _open(user):
    """The change in progress for this admin (not cancelled, not applied), or None."""
    return AdminEmailChange.objects.filter(user=user, cancelled_at__isnull=True, applied_at__isnull=True).order_by("-id").first()


def pending(user):
    return _open(user)


def start(user, new_email: str, request=None) -> None:
    new_email = (new_email or "").strip().lower()
    if new_email == user.email:
        raise ValidationError({"new_email": ["That is already your sign-in e-mail."]})
    taken = User.objects.filter(email=new_email).exists() or (
        AdminEmailChange.objects.filter(new_email=new_email, cancelled_at__isnull=True, applied_at__isnull=True)
        .exclude(user=user).exists()
    )
    if taken:
        raise ValidationError({"new_email": ["That e-mail cannot be used."]})
    now = timezone.now()
    code = new_code()
    with transaction.atomic():
        AdminEmailChange.objects.filter(user=user, cancelled_at__isnull=True, applied_at__isnull=True).update(cancelled_at=now)
        AdminEmailChange.objects.create(
            user=user,
            new_email=new_email,
            code_hash=hash_secret("email-change", code),
            code_expires_at=now + timedelta(minutes=settings.ADMIN_CODE_MINUTES),
        )
        log_action(user, "auth.admin_email_change_started", user, request=request, extra={"newEmail": new_email})
    body = (
        f"Someone asked to use this e-mail address to sign in to the SOA JAAGO admin portal.\n\n"
        f"The confirmation code is:\n\n    {pretty_code(code)}\n\n"
        f"It works once and expires in {settings.ADMIN_CODE_MINUTES} minutes. If this was not you, ignore this e-mail."
    )
    if not send_email(new_email, "Confirm your new SOA JAAGO admin e-mail", body):
        raise ServiceUnavailable("We could not send the confirmation e-mail. Please try again shortly.")


def confirm(user, typed: str, request=None) -> AdminEmailChange:
    now = timezone.now()
    problem = None
    with transaction.atomic():
        row = (
            AdminEmailChange.objects.select_for_update()
            .filter(user=user, confirmed_at__isnull=True, cancelled_at__isnull=True, applied_at__isnull=True,
                    code_expires_at__gt=now)
            .order_by("-id").first()
        )
        if row is None:
            problem = "That code is wrong or has expired. Start the change again."
        elif code_matches("email-change", typed, row.code_hash):
            secret = secrets.token_urlsafe(32)
            row.cancel_hash = hash_secret("email-cancel", secret)
            row.confirmed_at = now
            row.effective_at = now + timedelta(hours=settings.ADMIN_EMAIL_CHANGE_HOURS)
            row.save(update_fields=["cancel_hash", "confirmed_at", "effective_at"])
            log_action(user, "auth.admin_email_change_confirmed", user, request=request,
                       extra={"newEmail": row.new_email, "effectiveAt": row.effective_at.isoformat()})
        else:
            row.tries += 1
            if row.tries >= settings.ADMIN_CODE_MAX_TRIES:
                row.cancelled_at = now  # used up: start again
            row.save(update_fields=["tries", "cancelled_at"])
            problem = "That code is wrong or has expired. Start the change again."
    if problem:
        raise ValidationError({"code": [problem]})
    link = f"{settings.ADMIN_PORTAL_URL}/cancel-email-change?token={secret}"
    send_email(
        user.email,
        "SOA JAAGO admin: sign-in e-mail change requested",
        f"A request was made to move your SOA JAAGO admin sign-in from this address to {row.new_email}.\n\n"
        f"It will take effect after {row.effective_at.strftime('%d %b %Y, %H:%M UTC')}. Until then this address keeps working.\n\n"
        f"If this was NOT you, cancel it now (this also signs your account out everywhere):\n{link}\n\n"
        "If it was you, you do not need to do anything.",
    )
    return row


def cancel(user, request=None) -> bool:
    """The signed-in admin cancels their own change."""
    with transaction.atomic():
        row = _open(user)
        if row is None:
            return False
        row.cancelled_at = timezone.now()
        row.save(update_fields=["cancelled_at"])
        log_action(user, "auth.admin_email_change_cancelled", user, request=request, extra={"by": "admin"})
    return True


def cancel_with_token(secret: str, request=None) -> bool:
    """The "this was not me" link. Cancels the change and signs the account out everywhere."""
    if not secret or len(secret) > 200:
        return False
    with transaction.atomic():
        row = (
            AdminEmailChange.objects.select_for_update()
            .filter(cancel_hash=hash_secret("email-cancel", secret), confirmed_at__isnull=False,
                    cancelled_at__isnull=True, applied_at__isnull=True)
            .select_related("user").first()
        )
        if row is None:
            return False
        row.cancelled_at = timezone.now()
        row.save(update_fields=["cancelled_at"])
        revoke_all_refresh_tokens(row.user)
        AdminLoginCode.objects.filter(user=row.user, used_at__isnull=True).update(used_at=timezone.now())
        log_action(None, "auth.admin_email_change_cancelled", row.user, request=request, extra={"by": "link"})
    send_email(row.user.email, "SOA JAAGO admin: e-mail change cancelled",
               "The sign-in e-mail change was cancelled and your account was signed out everywhere.")
    return True


# --------------------------------------------------------------------------- taking effect
def _apply(change_id: int) -> bool:
    now = timezone.now()
    with transaction.atomic():
        change = AdminEmailChange.objects.select_for_update().get(pk=change_id)
        if change.applied_at or change.cancelled_at or not change.confirmed_at or change.effective_at > now:
            return False
        user = User.objects.select_for_update().get(pk=change.user_id)
        if User.objects.filter(email=change.new_email).exclude(pk=user.pk).exists():
            change.cancelled_at = now  # someone else took that e-mail while we waited
            change.save(update_fields=["cancelled_at"])
            log_action(None, "auth.admin_email_change_failed", user, extra={"reason": "email_taken"})
            return False
        old = user.email
        user.email = change.new_email
        user.save(update_fields=["email"])
        revoke_all_refresh_tokens(user)
        AdminLoginCode.objects.filter(user=user, used_at__isnull=True).update(used_at=now)
        change.applied_at = now
        change.save(update_fields=["applied_at"])
        log_action(None, "auth.admin_email_changed", user, extra={"from": old, "to": change.new_email})
    note = "Your SOA JAAGO admin sign-in e-mail was changed from {} to {}. If this was not you, contact the main admin at once."
    send_email(old, "SOA JAAGO admin: sign-in e-mail changed", note.format(old, change.new_email))
    send_email(change.new_email, "SOA JAAGO admin: sign-in e-mail changed", note.format(old, change.new_email))
    return True


def apply_due_for(email: str) -> int:
    """Apply any change that is due and involves this e-mail (as the old or the new address)."""
    if not email:
        return 0
    due = AdminEmailChange.objects.filter(
        confirmed_at__isnull=False, cancelled_at__isnull=True, applied_at__isnull=True, effective_at__lte=timezone.now(),
    ).filter(Q(user__email=email) | Q(new_email=email))
    return sum(1 for pk in list(due.values_list("pk", flat=True)) if _apply(pk))


def apply_all_due() -> int:
    due = AdminEmailChange.objects.filter(
        confirmed_at__isnull=False, cancelled_at__isnull=True, applied_at__isnull=True, effective_at__lte=timezone.now(),
    )
    return sum(1 for pk in list(due.values_list("pk", flat=True)) if _apply(pk))
