import logging

from django.core.cache import cache
from django.db import connections
from django.http import JsonResponse
from django.views.decorators.csrf import csrf_exempt
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

logger = logging.getLogger(__name__)


def _database_ok() -> bool:
    try:
        with connections["default"].cursor() as cursor:
            cursor.execute("SELECT 1")
            cursor.fetchone()
        return True
    except Exception as exc:  # noqa: BLE001 - any failure means "not ready"
        # Log only the exception class: messages can contain hostnames or credentials.
        logger.warning("health: database check failed (%s)", type(exc).__name__)
        return False


def _cache_ok() -> bool:
    """Round-trips a key through the cache (Redis in production)."""
    try:
        cache.set("health:ping", "pong", timeout=10)
        return cache.get("health:ping") == "pong"
    except Exception as exc:  # noqa: BLE001
        logger.warning("health: cache check failed (%s)", type(exc).__name__)
        return False


class HealthView(APIView):
    """GET /api/v1/health/ — readiness probe for load balancers, Docker and deploys.

    Checks the database and Redis. Public on purpose (explicit AllowAny, no authentication,
    no throttle so probes are never rejected) and it reveals nothing about the infrastructure:
    only "ok" with 200, or "unavailable" with 503.
    """

    authentication_classes: list = []
    permission_classes = [AllowAny]
    throttle_classes: list = []

    def get(self, request):
        healthy = _database_ok() and _cache_ok()
        response = Response(
            {"status": "ok"} if healthy else {"status": "unavailable"},
            status=200 if healthy else 503,
        )
        response["Cache-Control"] = "no-store"
        return response


# JSON for errors raised outside DRF (unknown URL, unhandled exception). No details leak.
def not_found(request, exception=None):
    return JsonResponse({"error": "Not found."}, status=404)


@csrf_exempt  # an unknown URL must answer 404 for POST/PUT/DELETE too, not a CSRF 403
def api_not_found(request, *args, **kwargs):
    """Route target for every unknown /api/ URL (see config/urls.py)."""
    return not_found(request)


def server_error(request):
    return JsonResponse({"error": "Something went wrong on our side."}, status=500)
