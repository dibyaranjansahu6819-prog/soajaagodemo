"""Task 1.4 / 1.3 — throttles for the account endpoints. Rates live in settings
(REST_FRAMEWORK.DEFAULT_THROTTLE_RATES) and are tuned in Task 1.12.
"""
from rest_framework.throttling import SimpleRateThrottle


class GoogleLoginRateThrottle(SimpleRateThrottle):
    """Per client IP (NUM_PROXIES decides which address that is), shared by every request to the
    sign-in endpoint whether or not it succeeds, so brute-force / token-spray attempts are slowed."""

    scope = "auth_google"

    def get_cache_key(self, request, view):
        return self.cache_format % {"scope": self.scope, "ident": self.get_ident(request)}


class SessionRateThrottle(SimpleRateThrottle):
    """Task 1.5: csrf / refresh / logout, per client IP (shared scope)."""

    scope = "auth_session"

    def get_cache_key(self, request, view):
        return self.cache_format % {"scope": self.scope, "ident": self.get_ident(request)}


class AdminLoginRateThrottle(SimpleRateThrottle):
    """Task 1.7: admin login and change-password, per client IP, counted for every attempt."""

    scope = "auth_admin"

    def get_cache_key(self, request, view):
        return self.cache_format % {"scope": self.scope, "ident": self.get_ident(request)}


class OnboardingRateThrottle(SimpleRateThrottle):
    """Task 1.6: per signed-in member, counted for every attempt (a bot cannot guess regNos freely)."""

    scope = "onboarding"

    def get_cache_key(self, request, view):
        if not request.user or not request.user.is_authenticated:
            return None
        return self.cache_format % {"scope": self.scope, "ident": request.user.pk}


class AvatarUploadRateThrottle(SimpleRateThrottle):
    """Per signed-in member: uploads are the expensive request (decode + re-encode)."""

    scope = "avatar_upload"

    def get_cache_key(self, request, view):
        if not request.user or not request.user.is_authenticated:
            return None
        return self.cache_format % {"scope": self.scope, "ident": request.user.pk}


class VouchRateThrottle(SimpleRateThrottle):
    """Task 1.9: per signed-in member, counted for every vouch attempt (a registration number cannot be guessed freely)."""

    scope = "vouch"

    def get_cache_key(self, request, view):
        if not request.user or not request.user.is_authenticated:
            return None
        return self.cache_format % {"scope": self.scope, "ident": request.user.pk}


class DisclaimerRateThrottle(SimpleRateThrottle):
    """Task 1.10: per signed-in member, counted for every acceptance attempt."""

    scope = "disclaimer"

    def get_cache_key(self, request, view):
        if not request.user or not request.user.is_authenticated:
            return None
        return self.cache_format % {"scope": self.scope, "ident": request.user.pk}
