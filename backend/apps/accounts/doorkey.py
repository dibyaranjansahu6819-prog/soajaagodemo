import hmac

from django.conf import settings
from django.http import JsonResponse

ADMIN_PREFIXES = ("/api/v1/admin/", "/api/v1/auth/admin/")


class AdminDoorKeyMiddleware:
    """Blocks every admin route behind a shared secret, ADMIN_DOOR_KEY. Empty (the default) turns
    this off entirely. A missing or wrong key gets the exact same 404 as a route that does not
    exist, so an outsider cannot tell the two apart."""

    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        if settings.ADMIN_DOOR_KEY and request.path.startswith(ADMIN_PREFIXES):
            given = request.headers.get("X-Admin-Door-Key", "")
            if not hmac.compare_digest(given, settings.ADMIN_DOOR_KEY):
                return JsonResponse({"error": "Not found."}, status=404)
        return self.get_response(request)