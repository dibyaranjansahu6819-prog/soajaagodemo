"""One error shape for the whole API:  { "error": "message" }  (work plan §2).

Validation failures also carry a "fields" object so forms can show per-field messages.
Stack traces and internal details are never returned.
"""
import logging
import math

from redis.exceptions import RedisError
from rest_framework import status
from rest_framework.exceptions import Throttled, ValidationError
from rest_framework.response import Response
from rest_framework.views import exception_handler as drf_exception_handler

logger = logging.getLogger(__name__)

CACHE_UNAVAILABLE_MESSAGE = "The service is temporarily unavailable. Please try again shortly."


def _first_message(detail) -> str:
    """Pull the first human-readable message out of DRF's nested error structures."""
    if isinstance(detail, dict):
        for value in detail.values():
            return _first_message(value)
        return "Invalid request."
    if isinstance(detail, (list, tuple)):
        return _first_message(detail[0]) if detail else "Invalid request."
    return str(detail)


def api_exception_handler(exc, context):
    if isinstance(exc, RedisError):
        # Redis (the shared cache and throttle counters, work plan v3 section 4) is unreachable. The request is refused
        # (fail CLOSED: throttling is never skipped, so an outage cannot be used to dodge the limits) with a clean 503
        # instead of an unhandled 500. Logged at ERROR so Sentry still sees the outage; only the class name is logged,
        # since the message can contain the Redis address or password.
        logger.error("cache backend unavailable (%s)", type(exc).__name__)
        response = Response({"error": CACHE_UNAVAILABLE_MESSAGE}, status=status.HTTP_503_SERVICE_UNAVAILABLE)
        response["Retry-After"] = "5"
        return response

    response = drf_exception_handler(exc, context)
    if response is None:
        return None  # unhandled -> Django's handler500 (config.views.server_error) returns JSON

    if isinstance(exc, ValidationError):
        fields = response.data if isinstance(response.data, dict) else None
        body = {"error": _first_message(response.data)}
        if fields:
            body["fields"] = fields
        response.data = body
    elif isinstance(exc, Throttled):
        wait = math.ceil(exc.wait) if exc.wait else None
        message = "Too many requests. Please try again" + (f" in {wait} seconds." if wait else " shortly.")
        response.data = {"error": message}
    else:
        detail = response.data.get("detail") if isinstance(response.data, dict) else response.data
        response.data = {"error": _first_message(detail)}

    if response.status_code == status.HTTP_401_UNAUTHORIZED and not response.get("WWW-Authenticate"):
        response["WWW-Authenticate"] = "Bearer"
    return response
