"""Request and query timing log (work plan v3 section 4, Visibility)."""
from django.http import HttpResponse
from django.test import RequestFactory, TestCase, override_settings

from apps.accounts.models import User
from config.middleware import RequestTimingMiddleware

LOGGER = "jaago.timing"


def run(get_response, path="/api/v1/x/", method="get"):
    request = getattr(RequestFactory(), method)(path)
    return RequestTimingMiddleware(get_response)(request)


class RequestTimingTests(TestCase):
    def test_middleware_is_installed_first(self):
        from django.conf import settings

        self.assertEqual(settings.MIDDLEWARE[0], "config.middleware.RequestTimingMiddleware")

    def test_logs_one_line_with_method_path_status_and_query_numbers(self):
        def view(request):
            User.objects.filter(email="someone@example.com").exists()
            User.objects.count()
            return HttpResponse(status=201)

        with self.assertLogs(LOGGER, level="INFO") as logs:
            run(view, method="post")
        self.assertEqual(len(logs.records), 1)
        line = logs.records[0].getMessage()
        self.assertTrue(line.startswith("POST /api/v1/x/ status=201 ms="), line)
        self.assertIn("queries=2", line)
        self.assertIn("db_ms=", line)
        self.assertIn("slowest_query_ms=", line)

    def test_real_endpoint_through_the_full_stack_is_logged(self):
        with self.assertLogs(LOGGER, level="INFO") as logs:
            response = self.client.get("/api/v1/health/")
        self.assertEqual(response.status_code, 200)
        self.assertIn("GET /api/v1/health/ status=200", logs.records[0].getMessage())

    def test_query_string_is_never_logged(self):
        with self.assertLogs(LOGGER, level="INFO") as logs:
            self.client.get("/api/v1/health/?token=SECRET-VALUE&q=asha")
        self.assertNotIn("SECRET-VALUE", logs.output[0])
        self.assertNotIn("asha", logs.output[0])
        self.assertNotIn("?", logs.records[0].getMessage())

    @override_settings(SLOW_QUERY_MS=0)
    def test_slow_query_logs_the_sql_template_but_never_the_values(self):
        def view(request):
            list(User.objects.filter(email="leak-me@example.com"))
            return HttpResponse()

        with self.assertLogs(LOGGER, level="WARNING") as logs:
            run(view)
        text = "\n".join(logs.output)
        self.assertIn("slow query ms=", text)
        self.assertIn("SELECT", text)
        self.assertNotIn("leak-me@example.com", text)

    @override_settings(REQUEST_SLOW_MS=0)
    def test_slow_request_is_a_warning(self):
        with self.assertLogs(LOGGER, level="WARNING") as logs:
            run(lambda request: HttpResponse())
        self.assertEqual(logs.records[0].levelname, "WARNING")

    def test_a_failing_view_is_still_logged_as_500_and_the_error_propagates(self):
        def view(request):
            raise RuntimeError("boom")

        with self.assertLogs(LOGGER, level="INFO") as logs:
            with self.assertRaises(RuntimeError):
                run(view)
        self.assertIn("status=500", logs.records[0].getMessage())

    def test_default_level_is_quiet_outside_production_and_info_in_production(self):
        import pathlib

        base = pathlib.Path(__file__).resolve().parent.parent
        self.assertIn('"jaago.timing"', (base / "settings.py").read_text(encoding="utf-8"))
        self.assertIn('env("REQUEST_TIMING_LOG_LEVEL", "WARNING")', (base / "settings.py").read_text(encoding="utf-8"))
        self.assertIn('env("REQUEST_TIMING_LOG_LEVEL", "INFO")', (base / "settings_prod.py").read_text(encoding="utf-8"))
