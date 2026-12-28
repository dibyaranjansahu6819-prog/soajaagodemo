"""Start-up safeguards in config/settings_prod.py and config/settings_dev.py (work plan v3 §4, §5).

Each case imports a settings module in a fresh interpreter with a fully controlled environment, because
the guards run at import time. Dummy values only; nothing connects to a database, Redis or S3.
"""
import os
import subprocess
import sys
from pathlib import Path

from django.test import SimpleTestCase

BACKEND = Path(__file__).resolve().parents[2]

PROD_ENV = {
    "SECRET_KEY": "dummy-test-key-Zq8vN3xLw5RtYb7KpM2cD9fHj4GsA6eU1oIiPlXn0VmBhTy",
    "QR_SECRET_KEY": "dummy-qr-key-Hs7Wd2mQx9ZcL4vTn8BeR5yKf3GaJ6pUo1ViSl0Xw",  # Person 3: its own value, never the SECRET_KEY
    "ALLOWED_HOSTS": "api.example.org",
    "DATABASE_URL": "postgres://u:p@db.example.org:5432/x",
    "REDIS_URL": "redis://:p@redis.example.org:6379/0",
    "CORS_ALLOWED_ORIGINS": "https://example.org",
    "CSRF_TRUSTED_ORIGINS": "https://example.org",
    "GOOGLE_CLIENT_ID": "test.apps.googleusercontent.com",
    "CAPTCHA_PROVIDER": "turnstile",
    "TURNSTILE_SECRET": "dummy",
    "CAPTCHA_DEV_BYPASS": "false",
    "REFRESH_COOKIE_SECURE": "true",
    "CELERY_TASK_ALWAYS_EAGER": "false",
    "CELERY_BROKER_URL": "",
    "AWS_STORAGE_BUCKET_NAME": "b",
    "AWS_PRIVATE_STORAGE_BUCKET_NAME": "private-b",
    "AWS_ACCESS_KEY_ID": "a",
    "AWS_SECRET_ACCESS_KEY": "s",
    "ACCESS_TOKEN_MINUTES": "15",
    "ADMIN_LOGIN_MAX_FAILURES": "5",
    "SENTRY_DSN": "",
    "LOADTEST_DATABASE_URL": "",  # never inherited from a developer's .env
    "DEV_AUTO_UNLOCK_VOICES": "false",  # a developer's .env may switch the local testing helper on
    "ADMIN_PASSWORD_LOGIN_ENABLED": "false",
    "EMAIL_HOST": "smtp.example.org",
    "EMAIL_USE_TLS": "true",
    "EMAIL_USE_SSL": "false",
    "DEFAULT_FROM_EMAIL": "SOA JAAGO <no-reply@example.org>",
    "ADMIN_PORTAL_URL": "https://admin.example.org",
    "MAIN_ADMIN_EMAIL": "owner@example.org",
}

DEV_ENV = {
    "SECRET_KEY": "dummy-dev-key",
    "ALLOWED_HOSTS": "localhost,127.0.0.1",
    "CORS_ALLOWED_ORIGINS": "http://localhost:5173,http://127.0.0.1:5174",
    "CSRF_TRUSTED_ORIGINS": "http://localhost:5173,http://[::1]:5174",
    "LOADTEST_DATABASE_URL": "",  # never inherited from a developer's .env
}


def load(module: str, overrides: dict, base: dict):
    """Import `module` in a new interpreter; returns (returncode, stderr)."""
    env = {**os.environ, **base, **overrides}
    result = subprocess.run(
        [sys.executable, "-W", "always", "-c", f"import {module}"],
        cwd=BACKEND, env=env, capture_output=True, text=True, timeout=60,
    )
    return result.returncode, result.stderr


def prod(**overrides):
    return load("config.settings_prod", overrides, PROD_ENV)


def dev(**overrides):
    return load("config.settings_dev", overrides, DEV_ENV)


class ProductionAccessTokenTests(SimpleTestCase):
    def test_fifteen_minutes_is_accepted(self):
        code, err = prod()
        self.assertEqual(code, 0, err)

    def test_boundaries_are_accepted(self):
        for minutes in ("5", "30"):
            with self.subTest(minutes=minutes):
                code, err = prod(ACCESS_TOKEN_MINUTES=minutes)
                self.assertEqual(code, 0, err)

    def test_too_long_or_too_short_is_refused(self):
        for minutes in ("0", "-1", "4", "31", "1440"):
            with self.subTest(minutes=minutes):
                code, err = prod(ACCESS_TOKEN_MINUTES=minutes)
                self.assertNotEqual(code, 0)
                self.assertIn("ACCESS_TOKEN_MINUTES", err)

    def test_refresh_lifetime_is_not_constrained(self):
        code, err = prod(REFRESH_TOKEN_DAYS="30")
        self.assertEqual(code, 0, err)


class ProductionAdminLockoutTests(SimpleTestCase):
    def test_five_is_accepted(self):
        code, err = prod(ADMIN_LOGIN_MAX_FAILURES="5")
        self.assertEqual(code, 0, err)

    def test_any_other_value_is_refused(self):
        for value in ("0", "1", "4", "6", "100"):
            with self.subTest(value=value):
                code, err = prod(ADMIN_LOGIN_MAX_FAILURES=value)
                self.assertNotEqual(code, 0)
                self.assertIn("ADMIN_LOGIN_MAX_FAILURES", err)


class ProductionAdminSignInTests(SimpleTestCase):
    """Admins sign in with e-mailed one-time passwords, so production must send e-mail and keep password sign-in off."""

    def test_the_normal_setup_starts(self):
        code, err = prod()
        self.assertEqual(code, 0, err)

    def test_each_unsafe_value_is_refused(self):
        cases = {
            "ADMIN_PASSWORD_LOGIN_ENABLED": ("true", "ADMIN_PASSWORD_LOGIN_ENABLED"),
            "EMAIL_HOST": ("", "EMAIL_HOST"),
            "DEFAULT_FROM_EMAIL": ("SOA JAAGO <no-reply@localhost>", "DEFAULT_FROM_EMAIL"),
            "ADMIN_PORTAL_URL": ("http://admin.example.org", "ADMIN_PORTAL_URL"),
        }
        for name, (value, message) in cases.items():
            with self.subTest(name=name):
                code, err = prod(**{name: value})
                self.assertNotEqual(code, 0)
                self.assertIn(message, err)

    def test_tls_and_ssl_together_are_refused(self):
        code, err = prod(EMAIL_USE_TLS="true", EMAIL_USE_SSL="true")
        self.assertNotEqual(code, 0)
        self.assertIn("EMAIL_USE_TLS", err)

    def test_an_empty_main_admin_e_mail_warns_but_starts(self):
        code, err = prod(MAIN_ADMIN_EMAIL="")
        self.assertEqual(code, 0, err)
        self.assertIn("MAIN_ADMIN_EMAIL is empty", err)


class ProductionSentryWarningTests(SimpleTestCase):
    def test_empty_dsn_warns_but_starts(self):
        code, err = prod(SENTRY_DSN="")
        self.assertEqual(code, 0, err)
        self.assertIn("SENTRY_DSN is empty", err)

    def test_no_proxy_setting_is_required(self):
        code, err = prod(BEHIND_PROXY="false", NUM_PROXIES="0")
        self.assertEqual(code, 0, err)


class ProductionLoadtestGuardTests(SimpleTestCase):
    def test_a_load_test_database_is_refused_in_production(self):
        code, err = prod(LOADTEST_DATABASE_URL="postgres://u:p@db.example.org:5432/x_loadtest")
        self.assertNotEqual(code, 0)
        self.assertIn("LOADTEST_DATABASE_URL", err)

    def test_empty_loadtest_setting_is_fine(self):
        code, err = prod(LOADTEST_DATABASE_URL="")
        self.assertEqual(code, 0, err)


class LoadtestServerSettingsTests(SimpleTestCase):
    """config/settings_loadtest.py: the server under test can only ever use the load-test database."""

    URL = "postgres://u:p@localhost:5432/jaago_loadtest"

    def inspect(self, **overrides):
        env = {**os.environ, **DEV_ENV, **overrides}
        code = (
            "import config.settings_loadtest as s;"
            "d=s.DATABASES;"
            "print(sorted(d), d['default']['NAME'], d['default']['ENGINE'].rsplit('.',1)[1], s.DEBUG)"
        )
        result = subprocess.run([sys.executable, "-c", code], cwd=BACKEND, env=env, capture_output=True, text=True, timeout=60)
        return result.returncode, result.stdout.strip(), result.stderr

    def test_the_loadtest_database_becomes_the_only_database(self):
        code, out, err = self.inspect(LOADTEST_DATABASE_URL=self.URL, DATABASE_URL="sqlite:///db.sqlite3")
        self.assertEqual(code, 0, err)
        self.assertEqual(out, "['default'] jaago_loadtest postgresql False")

    def test_it_never_falls_back_to_the_normal_database(self):
        code, out, err = self.inspect(LOADTEST_DATABASE_URL="")
        self.assertNotEqual(code, 0)
        self.assertIn("LOADTEST_DATABASE_URL", err)

    def test_sqlite_and_unmarked_names_are_refused(self):
        for url in ("sqlite:///loadtest.sqlite3", "postgres://u:p@localhost:5432/soajaago",
                    "postgres://u:p@localhost:5432/prod"):
            with self.subTest(url=url):
                code, out, err = self.inspect(LOADTEST_DATABASE_URL=url)
                self.assertNotEqual(code, 0)
                self.assertIn("ImproperlyConfigured", err)

    def test_real_hostnames_are_still_refused_by_the_development_guard(self):
        code, out, err = self.inspect(LOADTEST_DATABASE_URL=self.URL, ALLOWED_HOSTS="api.example.org")
        self.assertNotEqual(code, 0)
        self.assertIn("settings_prod", err)

    def test_the_error_does_not_leak_the_database_url_password(self):
        code, out, err = self.inspect(LOADTEST_DATABASE_URL="postgres://u:topsecretpw@localhost:5432/prod")
        self.assertNotEqual(code, 0)
        self.assertNotIn("topsecretpw", err)


class DevelopmentSettingsGuardTests(SimpleTestCase):
    def test_local_configuration_still_loads(self):
        code, err = dev()
        self.assertEqual(code, 0, err)

    def test_real_allowed_host_is_refused(self):
        code, err = dev(ALLOWED_HOSTS="localhost,api.example.org")
        self.assertNotEqual(code, 0)
        self.assertIn("settings_prod", err)

    def test_real_origin_is_refused(self):
        for name in ("CORS_ALLOWED_ORIGINS", "CSRF_TRUSTED_ORIGINS"):
            with self.subTest(name=name):
                code, err = dev(**{name: "https://example.org"})
                self.assertNotEqual(code, 0)
                self.assertIn("settings_prod", err)

    def test_celery_module_cannot_fall_back_to_dev_on_a_real_server(self):
        env = {**os.environ, **DEV_ENV, "ALLOWED_HOSTS": "api.example.org"}
        env.pop("DJANGO_SETTINGS_MODULE", None)
        result = subprocess.run(
            [sys.executable, "-c", "import django, config.celery; django.setup()"],
            cwd=BACKEND, env=env, capture_output=True, text=True, timeout=60,
        )
        self.assertNotEqual(result.returncode, 0)
        self.assertIn("settings_prod", result.stderr)

    def test_manage_py_cannot_fall_back_to_dev_on_a_real_server(self):
        env = {**os.environ, **DEV_ENV, "ALLOWED_HOSTS": "api.example.org"}
        env.pop("DJANGO_SETTINGS_MODULE", None)
        result = subprocess.run(
            [sys.executable, "manage.py", "check"],
            cwd=BACKEND, env=env, capture_output=True, text=True, timeout=60,
        )
        self.assertNotEqual(result.returncode, 0)
        self.assertIn("settings_prod", result.stderr)


class ProductionQrSecretKeyTests(SimpleTestCase):
    """Person 3: the attendance QR codes are derived from QR_SECRET_KEY, so production refuses a weak or shared one."""

    def test_a_real_value_is_accepted(self):
        code, err = prod()
        self.assertEqual(code, 0, err)

    def test_missing_short_placeholder_and_shared_values_are_refused(self):
        secret = PROD_ENV["SECRET_KEY"]
        for label, value in (("missing", ""), ("short", "short-key"), ("placeholder", "change-me-too-" + "x" * 30),
                             ("dev value", "dev-only-qr-secret-not-for-production-" + "x" * 10), ("same as SECRET_KEY", secret)):
            with self.subTest(label):
                code, err = prod(QR_SECRET_KEY=value)
                self.assertNotEqual(code, 0, label)
                self.assertIn("QR_SECRET_KEY", err)

    def test_development_falls_back_to_the_secret_key(self):
        code, err = dev()
        self.assertEqual(code, 0, err)
