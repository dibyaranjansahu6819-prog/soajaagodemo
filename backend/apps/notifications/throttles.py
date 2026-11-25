"""Task 1.11 — per-member throttles. Rates live in settings (REST_FRAMEWORK.DEFAULT_THROTTLE_RATES)."""
from rest_framework.throttling import SimpleRateThrottle


class _PerMemberThrottle(SimpleRateThrottle):
    def get_cache_key(self, request, view):
        if not request.user or not request.user.is_authenticated:
            return None
        return self.cache_format % {"scope": self.scope, "ident": request.user.pk}


class NotificationReadThrottle(_PerMemberThrottle):
    """GET list: generous, because the frontend may poll."""

    scope = "notifications_read"


class NotificationWriteThrottle(_PerMemberThrottle):
    """Mark one / mark all as read."""

    scope = "notifications_write"
