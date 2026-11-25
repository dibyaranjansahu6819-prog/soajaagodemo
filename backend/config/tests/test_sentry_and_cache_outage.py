"""Task 1.12 hardening: Sentry must not receive credentials or private data, and a Redis outage must be a clean 503.

No network is used: Sentry is never initialised with a reachable server here, and the cache failure is simulated."""
import os
import subprocess
import sys
from unittest import mock

from django.core.cache import cache
from django.test import SimpleTestCase, TestCase
from redis.exceptions import ConnectionError as RedisConnectionError
from redis.exceptions import TimeoutError as RedisTimeoutError
from rest_framework.throttling import SimpleRateThrottle
from sentry_sdk.scrubber import EventScrubber

from config import sentry
from config.tests.test_settings_safeguards import BACKEND, PROD_ENV

SECRETS = {
    "idToken": "google-id-token-value", "captchaToken": "captcha-value", "accessToken": "access-value",
    "refreshToken": "refresh-value", "currentPassword": "old-pw", "newPassword": "new-pw",
    "regNo": "2301010042", "mobile": "9876543210", "emergencyContact": "9000000000",
}
HARMLESS = {"name": "Asha", "semester": 3}


def sample_event():
    body = {**SECRETS, **HARMLESS, "nested": [{"captchaToken": "deep-value"}]}
    return {
        "request": {"data": dict(body), "headers": {"Authorization": "Bearer x", "X-CSRFToken": "c"}},
        "extra": dict(body),
        "breadcrumbs": {"values": [{"data": dict(body)}]},
        "exception": {"values": [{"stacktrace": {"frames": [{"vars": {"refresh": "raw-refresh", "idToken": "t", "name": "Asha"}}]}}]},
    }


class SentryScrubbingTests(SimpleTestCase):
    def test_sentrys_default_scrubber_misses_this_projects_camelcase_keys(self):
        """Documents the problem: the stock denylist matches exact key names only."""
        event = sample_event()
        EventScrubber(recursive=True).scrub_event(event)
        self.assertEqual(event["request"]["data"]["captchaToken"], "captcha-value")  # leaked by default
        self.assertEqual(event["request"]["data"]["regNo"], "2301010042")

    def test_the_project_scrubber_hides_every_credential_and_private_field(self):
        event = sample_event()
        sentry.build_scrubber().scrub_event(event)
        for section in (event["request"]["data"], event["extra"], event["breadcrumbs"]["values"][0]["data"]):
            for key in SECRETS:
                self.assertNotEqual(section[key], SECRETS[key], key)
                self.assertNotIn(SECRETS[key], str(section[key]))
            self.assertEqual(section["name"], "Asha")  # ordinary fields are left alone
            self.assertNotEqual(section["nested"][0]["captchaToken"], "deep-value")  # recursive
        frame = event["exception"]["values"][0]["stacktrace"]["frames"][0]["vars"]
        self.assertNotEqual(frame["refresh"], "raw-refresh")
        self.assertNotEqual(frame["idToken"], "t")
        self.assertEqual(frame["name"], "Asha")
        self.assertNotEqual(event["request"]["headers"]["Authorization"], "Bearer x")

    def test_init_options(self):
        options = sentry.init_options("https://key@example.invalid/1", "production", None, 0.0)
        self.assertEqual(options["max_request_body_size"], "never")
        self.assertIs(options["include_local_variables"], False)
        self.assertIs(options["send_default_pii"], False)
        self.assertIsInstance(options["event_scrubber"], EventScrubber)
        self.assertIsNone(options["release"])
        self.assertEqual((options["dsn"], options["environment"], options["traces_sample_rate"]),
                         ("https://key@example.invalid/1", "production", 0.0))

    def test_production_settings_apply_these_options_when_a_dsn_is_set(self):
        code = (
            "import sentry_sdk, config.settings_prod;"
            "o = sentry_sdk.get_client().options;"
            "print(o['max_request_body_size'], o['include_local_variables'], o['send_default_pii'])"
        )
        env = {**os.environ, **PROD_ENV, "SENTRY_DSN": "https://publickey@o0.ingest.sentry.io/0"}
        result = subprocess.run([sys.executable, "-c", code], cwd=BACKEND, env=env, capture_output=True, text=True, timeout=60)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(result.stdout.strip(), "never False False")


class FailingCache:
    """Stands in for an unreachable Redis."""

    def __init__(self, error):
        self.error = error

    def get(self, *args, **kwargs):
        raise self.error

    set = get


class RedisOutageTests(TestCase):
    URL = "/api/v1/auth/csrf/"  # public, throttled per IP: needs the cache before it does anything else

    def get(self):
        return self.client.get(self.URL)

    def test_a_redis_outage_is_a_clean_503_not_a_500(self):
        for error in (RedisConnectionError("connection refused at redis://:secretpw@10.0.0.9:6379"),
                      RedisTimeoutError("timed out")):
            with self.subTest(error=type(error).__name__), mock.patch.object(SimpleRateThrottle, "cache", FailingCache(error)):
                response = self.get()
            self.assertEqual(response.status_code, 503)
            self.assertEqual(response.json(), {"error": "The service is temporarily unavailable. Please try again shortly."})
            self.assertEqual(response["Retry-After"], "5")

    def test_the_outage_response_leaks_nothing(self):
        error = RedisConnectionError("connection refused at redis://:secretpw@10.0.0.9:6379")
        with mock.patch.object(SimpleRateThrottle, "cache", FailingCache(error)):
            response = self.get()
        text = response.content.decode() + str(dict(response.headers))
        for leaked in ("secretpw", "10.0.0.9", "redis://", "Traceback"):
            self.assertNotIn(leaked, text)

    def test_the_outage_is_logged_at_error_level_without_the_message(self):
        error = RedisConnectionError("connection refused at redis://:secretpw@10.0.0.9:6379")
        with mock.patch.object(SimpleRateThrottle, "cache", FailingCache(error)), \
                self.assertLogs("config.api.exceptions", level="ERROR") as logs:
            self.get()
        joined = " ".join(logs.output)
        self.assertIn("ConnectionError", joined)
        self.assertNotIn("secretpw", joined)

    def test_it_fails_closed_a_request_is_never_let_through_unthrottled(self):
        """The view must not run when its throttle cannot count: no 200 for the public CSRF endpoint."""
        with mock.patch.object(SimpleRateThrottle, "cache", FailingCache(RedisConnectionError("down"))):
            self.assertNotEqual(self.get().status_code, 200)

    def test_normal_operation_is_unchanged(self):
        cache.clear()
        response = self.get()
        self.assertEqual(response.status_code, 200)
        self.assertIn("csrfToken", response.json())

    def test_other_errors_keep_their_existing_handling(self):
        response = self.client.get("/api/v1/does-not-exist/")
        self.assertEqual(response.status_code, 404)
        self.assertEqual(response.json(), {"error": "Not found."})


class RedisThrottlingConfigurationTests(SimpleTestCase):
    """Work plan v3 section 4: "Redis for the cache and for rate-limit counters, so limits are shared across all servers"."""

    def test_production_uses_redis_for_the_default_cache_which_drf_throttling_uses(self):
        code = (
            "from django.conf import settings;"
            "from rest_framework.throttling import SimpleRateThrottle;"
            "import django.core.cache as c;"
            "print(settings.CACHES['default']['BACKEND'].rsplit('.', 1)[1], SimpleRateThrottle.cache is c.cache)"
        )
        env = {**os.environ, **PROD_ENV, "DJANGO_SETTINGS_MODULE": "config.settings_prod"}
        result = subprocess.run([sys.executable, "-c", code], cwd=BACKEND, env=env, capture_output=True, text=True, timeout=60)
        self.assertEqual(result.returncode, 0, result.stderr)
        self.assertEqual(result.stdout.strip(), "RedisCache True")

    def test_production_refuses_to_start_without_redis(self):
        env = {**os.environ, **PROD_ENV, "REDIS_URL": " "}
        result = subprocess.run([sys.executable, "-c", "import config.settings_prod"], cwd=BACKEND, env=env,
                                capture_output=True, text=True, timeout=60)
        self.assertNotEqual(result.returncode, 0)
        self.assertIn("REDIS_URL", result.stderr)

    def test_no_person_1_throttle_swaps_in_its_own_cache(self):
        from pathlib import Path

        for path in (BACKEND / "apps").glob("*/throttles.py"):
            self.assertNotRegex(path.read_text(encoding="utf-8"), r"(?m)^\s+cache\s*=", path.name)
