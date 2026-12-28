"""Task 1.1 skeleton checks: apps registered, default-deny, error shape, pagination, DB config.

Needs Django installed:  python manage.py test
"""
from django.apps import apps
from django.conf import settings
from django.test import SimpleTestCase, override_settings
from django.urls import include, path
from rest_framework.response import Response
from rest_framework.test import APIRequestFactory, APIClient
from rest_framework.views import APIView

from config.api.pagination import StandardPagination
from config.settings import apply_pgbouncer, database_from_url
from config.urls import API_V1, urlpatterns as root_patterns

EXPECTED_APPS = {
    "accounts", "notifications", "audit",  # Person 1
    "content", "posters", "registrations", "learning",  # Person 2
    "attendance", "impact", "community",  # Person 3
    "media_store",
}


class ForgotPermissions(APIView):
    """A view that never sets permission_classes — must be refused by the default."""

    authentication_classes: list = []

    def get(self, request):
        return Response({"secret": "should never be served"})


urlpatterns = [path("api/v1/", include([*API_V1, path("forgot/", ForgotPermissions.as_view())]))]
handler404 = "config.views.not_found"


@override_settings(ROOT_URLCONF=__name__)
class SkeletonTests(SimpleTestCase):
    def setUp(self):
        self.client = APIClient()

    def test_view_without_permission_classes_is_denied(self):
        res = self.client.get("/api/v1/forgot/")
        self.assertIn(res.status_code, (401, 403))
        self.assertNotIn("secret", res.json())
        self.assertIn("error", res.json())

    def test_unknown_url_returns_json_error(self):
        res = self.client.get("/api/v1/does-not-exist/")
        self.assertEqual(res.status_code, 404)
        self.assertEqual(res.json(), {"error": "Not found."})


class UnknownUrlJsonTests(SimpleTestCase):
    """Uses the REAL config.urls. Django's test runner forces DEBUG=False, so DEBUG=True (what
    `runserver` uses) is switched on explicitly: in debug mode Django skips `handler404` and renders
    an HTML page, which the /api/ catch-all route in config/urls.py prevents."""

    def assert_json_404(self, response):
        self.assertEqual(response.status_code, 404)
        self.assertEqual(response["Content-Type"], "application/json")
        self.assertEqual(response.json(), {"error": "Not found."})

    def test_unknown_api_url_is_json_with_debug_off(self):
        self.assert_json_404(self.client.get("/api/v1/does-not-exist/"))

    @override_settings(DEBUG=True)
    def test_unknown_api_url_is_json_with_debug_on(self):
        self.assertTrue(settings.DEBUG)
        self.assert_json_404(self.client.get("/api/v1/does-not-exist/"))
        self.assert_json_404(self.client.get("/api/does-not-exist/"))

    @override_settings(DEBUG=True)
    def test_missing_trailing_slash_is_a_404_not_a_redirect(self):
        self.assert_json_404(self.client.get("/api/v1/does-not-exist"))

    @override_settings(DEBUG=True)
    def test_unknown_url_answers_404_for_post_even_with_csrf_enforced(self):
        from django.test import Client

        strict = Client(enforce_csrf_checks=True)
        self.assert_json_404(strict.post("/api/v1/does-not-exist/", data="{}", content_type="application/json"))

    def test_non_api_unknown_url_uses_the_json_handler_when_debug_is_off(self):
        self.assert_json_404(self.client.get("/nothing-here/"))

    def test_real_endpoints_still_resolve(self):
        from django.urls import resolve

        self.assertEqual(resolve("/api/v1/health/").url_name, "health")


class ProjectConfigTests(SimpleTestCase):
    def test_root_urlconf_mounts_api_v1(self):
        self.assertEqual(str(root_patterns[0].pattern), "api/v1/")

    def test_all_project_apps_are_registered_inside_apps_package(self):
        labels = {config.label for config in apps.get_app_configs() if config.name.startswith("apps.")}
        self.assertEqual(labels, EXPECTED_APPS)

    def test_custom_user_model_is_set(self):
        self.assertEqual(settings.AUTH_USER_MODEL, "accounts.User")

    def test_drf_is_default_deny_json_only_and_paginated(self):
        drf = settings.REST_FRAMEWORK
        self.assertEqual(drf["DEFAULT_PERMISSION_CLASSES"], ["config.api.permissions.DenyAll"])
        self.assertEqual(drf["DEFAULT_RENDERER_CLASSES"], ["config.api.renderers.CamelCaseJSONRenderer"])
        self.assertEqual(drf["DEFAULT_PAGINATION_CLASS"], "config.api.pagination.StandardPagination")

    def test_page_size_can_never_exceed_100(self):
        request = APIRequestFactory().get("/?pageSize=1000")
        from rest_framework.request import Request

        self.assertEqual(StandardPagination().get_page_size(Request(request)), 100)
        self.assertEqual(StandardPagination.max_page_size, 100)

    def test_argon2_is_the_preferred_password_hasher(self):
        self.assertTrue(settings.PASSWORD_HASHERS[0].endswith("Argon2PasswordHasher"))

    def test_cors_is_an_explicit_list_without_wildcards(self):
        self.assertNotIn("*", settings.CORS_ALLOWED_ORIGINS)
        self.assertFalse(getattr(settings, "CORS_ALLOW_ALL_ORIGINS", False))

    def test_refresh_tokens_rotate_and_are_blacklisted(self):
        self.assertTrue(settings.SIMPLE_JWT["ROTATE_REFRESH_TOKENS"])
        self.assertTrue(settings.SIMPLE_JWT["BLACKLIST_AFTER_ROTATION"])
        self.assertEqual(settings.SIMPLE_JWT["ACCESS_TOKEN_LIFETIME"].total_seconds(), 15 * 60)


class DatabaseConfigTests(SimpleTestCase):
    def test_postgres_url_is_parsed(self):
        db = database_from_url("postgres://u:p%40ss@db.host:5432/jaago?sslmode=require")
        self.assertEqual(db["ENGINE"], "django.db.backends.postgresql")
        self.assertEqual((db["USER"], db["PASSWORD"], db["HOST"], db["PORT"], db["NAME"]), ("u", "p@ss", "db.host", "5432", "jaago"))
        self.assertEqual(db["OPTIONS"], {"sslmode": "require"})

    def test_unknown_database_scheme_is_rejected(self):
        from django.core.exceptions import ImproperlyConfigured

        with self.assertRaises(ImproperlyConfigured):
            database_from_url("mysql://x")

    def test_pgbouncer_turns_off_server_side_cursors_and_prepared_statements(self):
        db = apply_pgbouncer(database_from_url("postgres://u:p@pgbouncer:6432/jaago"))
        self.assertTrue(db["DISABLE_SERVER_SIDE_CURSORS"])
        self.assertIsNone(db["OPTIONS"]["prepare_threshold"])

    def test_pgbouncer_setting_leaves_sqlite_alone(self):
        db = database_from_url("sqlite:///db.sqlite3")
        self.assertEqual(apply_pgbouncer(db), db)
