"""Request and query timing log (work plan v3 section 4, "Visibility": "query and request timing logs").

One log line per request on the `jaago.timing` logger:
    METHOD /path status=200 ms=12.3 queries=4 db_ms=3.1 slowest_query_ms=1.2
A request slower than REQUEST_SLOW_MS, or a single query slower than SLOW_QUERY_MS, is logged at WARNING (an alert can
watch for those lines). Privacy: only the method, the path (never the query string), the status and numbers are logged.
Never headers, cookies, bodies, user data or SQL parameters; a slow query logs its SQL *template* only (placeholders).
"""
import logging
import time
from contextlib import ExitStack

from django.conf import settings
from django.db import connections

logger = logging.getLogger("jaago.timing")

SQL_TEMPLATE_LIMIT = 200


class _QueryTimer:
    """Passed to `connection.execute_wrapper`: counts queries and times each one."""

    def __init__(self, slow_query_ms: float):
        self.slow_query_ms = slow_query_ms
        self.count = 0
        self.total_ms = 0.0
        self.slowest_ms = 0.0

    def __call__(self, execute, sql, params, many, context):
        started = time.perf_counter()
        try:
            return execute(sql, params, many, context)
        finally:
            elapsed = (time.perf_counter() - started) * 1000
            self.count += 1
            self.total_ms += elapsed
            self.slowest_ms = max(self.slowest_ms, elapsed)
            if elapsed >= self.slow_query_ms:
                # `sql` holds placeholders (%s), the values are in `params` and are deliberately not logged.
                logger.warning("slow query ms=%.1f sql=%s", elapsed, " ".join(str(sql).split())[:SQL_TEMPLATE_LIMIT])


class RequestTimingMiddleware:
    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        slow_request_ms = getattr(settings, "REQUEST_SLOW_MS", 300)
        timer = _QueryTimer(getattr(settings, "SLOW_QUERY_MS", 100))
        started = time.perf_counter()
        status = 500  # what the client gets if the view raises and nothing else answers
        with ExitStack() as stack:
            for connection in connections.all():
                stack.enter_context(connection.execute_wrapper(timer))
            try:
                response = self.get_response(request)
                status = response.status_code
                return response
            finally:
                elapsed = (time.perf_counter() - started) * 1000
                level = logging.WARNING if elapsed >= slow_request_ms else logging.INFO
                logger.log(
                    level,
                    "%s %s status=%s ms=%.1f queries=%d db_ms=%.1f slowest_query_ms=%.1f",
                    request.method, request.path, status, elapsed, timer.count, timer.total_ms, timer.slowest_ms,
                )
