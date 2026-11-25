"""Task 1.5 — CSRF protection for the endpoints that act on the refresh COOKIE (refresh, logout).

DRF views are exempt from Django's CSRF middleware (they normally authenticate with a header a
browser never adds by itself). The cookie endpoints are different: the browser attaches the cookie
automatically, so they run Django's own CSRF check explicitly:

  1. GET /api/v1/auth/csrf/ sets an HttpOnly csrf cookie and returns the matching token in the body.
  2. The frontend sends that token in the X-CSRFToken header on POST auth/refresh/ and auth/logout/.
  3. Django also validates the Origin / Referer against CSRF_TRUSTED_ORIGINS.
"""
from django.middleware.csrf import CsrfViewMiddleware
from rest_framework.exceptions import PermissionDenied


class _CsrfCheck(CsrfViewMiddleware):
    def _reject(self, request, reason):
        return reason  # return the reason instead of an HTML 403 response


def enforce_csrf(request) -> None:
    """Raise 403 unless `request` carries a valid CSRF cookie + header pair (and a trusted origin)."""
    django_request = getattr(request, "_request", request)
    check = _CsrfCheck(lambda r: None)
    check.process_request(django_request)
    reason = check.process_view(django_request, None, (), {})
    if reason:
        raise PermissionDenied("CSRF verification failed.")
