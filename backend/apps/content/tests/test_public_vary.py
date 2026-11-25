"""
Public responses must stay CDN-cacheable even when the visitor sends cookies (task 2.2).
The older test only sent cookie-less requests, so it missed "Vary: Cookie".
"""
from django.conf import settings
from django.core.cache import cache
from django.http import HttpResponse
from django.test import Client, RequestFactory, SimpleTestCase, TestCase

from ..middleware import PublicNoVaryCookieMiddleware

ENDPOINTS = ["events", "missions", "sos", "stats", "gallery", "videos", "legends", "pledges"]


class PublicWithCookiesTests(TestCase):
    def setUp(self):
        cache.clear()

    def client_with_cookies(self):
        client = Client()
        client.cookies["sessionid"] = "stale-or-foreign-session"
        client.cookies["csrftoken"] = "abc"
        client.cookies["analytics"] = "1"
        return client

    def test_no_vary_cookie_and_no_set_cookie_when_the_visitor_sends_cookies(self):
        client = self.client_with_cookies()
        for name in ENDPOINTS:
            with self.subTest(name):
                r = client.get(f"/api/v1/public/{name}/")
                self.assertEqual(r.status_code, 200)
                self.assertEqual(r["Cache-Control"], "public, s-maxage=60")
                self.assertNotIn("cookie", r.get("Vary", "").lower())
                self.assertNotIn("Set-Cookie", r.headers)
                self.assertFalse(r.cookies)

    def test_a_malformed_csrf_cookie_is_not_replaced_on_a_public_response(self):
        # Django would answer with a fresh csrftoken cookie, even for a csrf-exempt view.
        for name in ENDPOINTS:
            with self.subTest(name):
                client = Client()
                client.cookies["csrftoken"] = "abc"  # not a valid token
                r = client.get(f"/api/v1/public/{name}/")
                self.assertFalse(r.cookies, dict(r.cookies))
                self.assertNotIn("Set-Cookie", r.headers)

    def test_other_vary_values_are_kept(self):
        r = self.client_with_cookies().get("/api/v1/public/stats/", HTTP_ORIGIN="http://localhost:5173")
        self.assertIn("origin", r.get("Vary", "").lower())

    def test_admin_api_is_untouched(self):
        # The strip is for /api/v1/public/ only; the admin API keeps Django's own headers.
        r = self.client_with_cookies().get("/api/v1/admin/events/")
        self.assertEqual(r.status_code, 401)
        self.assertNotIn("Set-Cookie", r.headers)

    def test_middleware_is_first_so_it_sees_the_final_response(self):
        # Person 1's timing middleware wraps everything, so it stays outermost; this one must come before every middleware that
        # touches cookies, so it sees the response after they have finished with it
        self.assertEqual(settings.MIDDLEWARE[0], "config.middleware.RequestTimingMiddleware")
        self.assertEqual(settings.MIDDLEWARE[1], "apps.content.middleware.PublicNoVaryCookieMiddleware")


class MiddlewareUnitTests(SimpleTestCase):
    def run_middleware(self, path, vary):
        def view(request):
            response = HttpResponse("ok")
            if vary is not None:
                response["Vary"] = vary
            return response
        return PublicNoVaryCookieMiddleware(view)(RequestFactory().get(path))

    def test_removes_cookie_only_on_public_paths(self):
        self.assertEqual(self.run_middleware("/api/v1/public/x/", "Cookie, origin")["Vary"], "origin")
        self.assertEqual(self.run_middleware("/api/v1/public/x/", "Cookie, Origin, Accept")["Vary"], "Origin, Accept")
        self.assertEqual(self.run_middleware("/api/v1/admin/x/", "Cookie, origin")["Vary"], "Cookie, origin")
        self.assertEqual(self.run_middleware("/admin/", "Cookie")["Vary"], "Cookie")

    def test_cookies_are_dropped_on_public_paths_only(self):
        def view(request):
            response = HttpResponse("ok")
            response.set_cookie("csrftoken", "x")
            return response
        public = PublicNoVaryCookieMiddleware(view)(RequestFactory().get("/api/v1/public/x/"))
        other = PublicNoVaryCookieMiddleware(view)(RequestFactory().get("/api/v1/admin/x/"))
        self.assertFalse(public.cookies)
        self.assertIn("csrftoken", other.cookies)

    def test_header_is_dropped_when_cookie_was_the_only_value(self):
        self.assertFalse(self.run_middleware("/api/v1/public/x/", "Cookie").has_header("Vary"))
        self.assertFalse(self.run_middleware("/api/v1/public/x/", "cookie").has_header("Vary"))

    def test_no_vary_header_is_fine(self):
        self.assertFalse(self.run_middleware("/api/v1/public/x/", None).has_header("Vary"))


class CacheSettingsTests(SimpleTestCase):
    def test_a_default_cache_is_configured(self):
        self.assertIn("default", settings.CACHES)
        redis_on = bool(settings.REDIS_URL)
        backend = settings.CACHES["default"]["BACKEND"]
        self.assertEqual(backend.endswith("RedisCache"), redis_on)
        if redis_on:  # a Redis outage must not take the landing page down
            self.assertTrue(settings.CACHES["default"]["OPTIONS"]["IGNORE_EXCEPTIONS"])
