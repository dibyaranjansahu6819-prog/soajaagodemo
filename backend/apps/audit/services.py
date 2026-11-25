"""The one function every app calls after an admin write:

    from apps.audit.services import log_action
    log_action(request.user, "poster.approve", poster, request=request)
    log_action(request.user, "voices.remove", post, request=request, extra={"voucherContacted": True})

Call it inside the same transaction as the write so a failed audit entry rolls the change back.
"""
import json

from django.conf import settings

from .models import AuditLog
from .utils import resolve_client_ip, scrub_extra

ACTION_MAX = 100
TARGET_MAX = 255


def client_ip(request) -> str | None:
    """IP of the client behind `request`, honouring NUM_PROXIES (same rule as DRF throttling)."""
    if request is None:
        return None
    meta = request.META
    num_proxies = getattr(settings, "REST_FRAMEWORK", {}).get("NUM_PROXIES", 0)
    return resolve_client_ip(meta.get("REMOTE_ADDR"), meta.get("HTTP_X_FORWARDED_FOR"), num_proxies)


def _target_label(target) -> str:
    if target is None:
        return ""
    if hasattr(target, "_meta") and getattr(target, "pk", None) is not None:
        label = f"{target._meta.label_lower}:{target.pk}"  # a model instance -> "app.model:pk"
    else:
        label = str(target)
    return label[:TARGET_MAX]


def log_action(user, action, target=None, request=None, extra=None) -> AuditLog:
    """Record who did what to what, and from where.

    user     the acting User (None / anonymous is allowed, e.g. a failed admin login)
    action   short machine-readable name, at most 100 characters ("local_admin.disable")
    target   a model instance (stored as "app.model:pk") or a plain string
    request  optional; when given the client IP is recorded
    extra    optional JSON-serialisable dict; values under keys that look like secrets
             (password, token, cookie...) are replaced with "[redacted]"
    """
    if not isinstance(action, str) or not action.strip():
        raise ValueError("log_action needs a non-empty action name.")
    action = action.strip()
    if len(action) > ACTION_MAX:
        raise ValueError(f"Action name is longer than {ACTION_MAX} characters.")
    if extra is not None and not isinstance(extra, dict):
        raise TypeError("extra must be a dict.")

    if user is None and request is not None:
        user = getattr(request, "user", None)
    actor = user if getattr(user, "is_authenticated", False) and getattr(user, "pk", None) else None

    # Round-trip through JSON so the stored value is always valid (dates, UUIDs -> strings).
    safe_extra = json.loads(json.dumps(scrub_extra(extra or {}), default=str))

    return AuditLog.objects.create(
        actor=actor,
        actor_email=getattr(actor, "email", "") or "",
        action=action,
        target=_target_label(target),
        ip_address=client_ip(request),
        extra=safe_extra,
    )
