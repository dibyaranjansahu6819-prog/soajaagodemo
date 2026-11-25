"""Unit tests for the load-test helpers. No Locust run, no network, no database."""
import json
import tempfile
from pathlib import Path

from django.test import SimpleTestCase
from django.urls import resolve

from load_tests import safety, tokens

DEFAULT_FILE = Path("tokens") / "loadtest_tokens.json"


def entry(i, **changes):
    data = {
        "email": f"member-{i:06d}@loadtest.invalid", "userId": 100 + i, "profileId": 200 + i,
        "access": f"access-{i}", "refresh": f"refresh-{i}",
    }
    data.update(changes)
    return data


def token_data(count=3, **top):
    data = {"version": 1, "database": "jaago_loadtest", "createdAt": "x", "users": [entry(i) for i in range(1, count + 1)]}
    data.update(top)
    return data


class BaseUrlTests(SimpleTestCase):
    def test_local_hosts_are_accepted(self):
        for raw, expected in {
            "http://localhost:8000": "http://localhost:8000",
            "http://127.0.0.1:8000/": "http://127.0.0.1:8000",
            "https://localhost": "https://localhost",
            "http://[::1]:8000": "http://[::1]:8000",
        }.items():
            with self.subTest(raw=raw):
                self.assertEqual(safety.validate_base_url(raw), expected)

    def test_a_missing_url_is_refused_there_is_no_default(self):
        for raw in ("", "   ", None):
            with self.subTest(raw=raw), self.assertRaises(safety.UnsafeConfig):
                safety.validate_base_url(raw)

    def test_a_remote_host_must_be_listed_exactly_and_use_https(self):
        self.assertEqual(
            safety.validate_base_url("https://staging.example.org", "staging.example.org"), "https://staging.example.org"
        )
        self.assertEqual(
            safety.validate_base_url("https://staging.example.org:8443", "other.example.org, STAGING.example.org"),
            "https://staging.example.org:8443",
        )
        for raw, allowed in [
            ("https://staging.example.org", ""),
            ("https://staging.example.org", "other.example.org"),
            ("https://api.staging.example.org", "staging.example.org"),
            ("http://staging.example.org", "staging.example.org"),
        ]:
            with self.subTest(raw=raw, allowed=allowed), self.assertRaises(safety.UnsafeConfig):
                safety.validate_base_url(raw, allowed)

    def test_wildcards_are_never_accepted(self):
        for allowed in ("*", "*.example.org", "staging.example.org,*"):
            with self.subTest(allowed=allowed), self.assertRaises(safety.UnsafeConfig):
                safety.validate_base_url("https://staging.example.org", allowed)

    def test_odd_urls_are_refused(self):
        for raw in (
            "ftp://localhost", "localhost:8000", "http://", "http://user:pw@localhost:8000",
            "http://localhost:8000/api/v1", "http://localhost:8000/?x=1", "http://localhost:8000/#x",
        ):
            with self.subTest(raw=raw), self.assertRaises(safety.UnsafeConfig):
                safety.validate_base_url(raw)


class SettingsTests(SimpleTestCase):
    def load(self, **env):
        return safety.load_settings({"LOADTEST_BASE_URL": "http://localhost:8000", **env}, DEFAULT_FILE)

    def test_defaults(self):
        config = self.load()
        self.assertEqual(config.base_url, "http://localhost:8000")
        self.assertEqual((config.wait_min, config.wait_max), (3, 10))
        self.assertEqual(config.read_p95_limit_ms, 300)  # work plan v3 section 4
        self.assertEqual(config.origin, "http://localhost:5173")
        self.assertEqual(config.token_file, DEFAULT_FILE)

    def test_bad_values_are_refused(self):
        for env in (
            {"LOADTEST_WAIT_MIN": "abc"}, {"LOADTEST_WAIT_MIN": "0"}, {"LOADTEST_WAIT_MIN": "5", "LOADTEST_WAIT_MAX": "2"},
            {"LOADTEST_REFRESH_AFTER_SECONDS": "5"}, {"LOADTEST_REFRESH_AFTER_SECONDS": "900"},
            {"LOADTEST_ORIGIN": "localhost:5173"}, {"LOADTEST_ORIGIN": "http://localhost:5173/path"},
        ):
            with self.subTest(env=env), self.assertRaises(safety.UnsafeConfig):
                self.load(**env)

    def test_the_base_url_guard_applies(self):
        with self.assertRaises(safety.UnsafeConfig):
            safety.load_settings({"LOADTEST_BASE_URL": "https://example.org"}, DEFAULT_FILE)


class TokenDataTests(SimpleTestCase):
    def test_a_valid_file_is_accepted(self):
        accounts = safety.validate_token_data(token_data(3))
        self.assertEqual([a.profile_id for a in accounts], [201, 202, 203])

    def test_tokens_never_appear_in_repr(self):
        text = repr(safety.validate_token_data(token_data(1))[0])
        self.assertNotIn("access-1", text)
        self.assertNotIn("refresh-1", text)

    def test_files_that_are_not_for_a_loadtest_database_are_refused(self):
        for database in ("soajaago", "", None, "prod"):
            with self.subTest(database=database), self.assertRaises(safety.UnsafeConfig):
                safety.validate_token_data(token_data(2, database=database))

    def test_real_member_accounts_are_refused(self):
        data = token_data(2)
        data["users"][1]["email"] = "someone@example.com"
        with self.assertRaises(safety.UnsafeConfig):
            safety.validate_token_data(data)

    def test_malformed_files_are_refused(self):
        bad = [
            None, [], {"version": 2, "database": "jaago_loadtest", "users": [entry(1)]}, token_data(0),
            token_data(safety.MAX_ACCOUNTS + 1),
        ]
        data = token_data(2)
        data["users"][0]["access"] = ""
        bad.append(data)
        data = token_data(2)
        data["users"][0]["userId"] = "5"
        bad.append(data)
        data = token_data(2)
        del data["users"][1]["refresh"]
        bad.append(data)
        data = token_data(2)
        data["users"][1] = dict(data["users"][0])  # duplicate account
        bad.append(data)
        for item in bad:
            with self.subTest(item=str(item)[:60]), self.assertRaises(safety.UnsafeConfig):
                safety.validate_token_data(item)

    def test_loading_from_disk(self):
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / "t.json"
            path.write_text(json.dumps(token_data(2)), encoding="utf-8")
            self.assertEqual(len(safety.load_token_file(path)), 2)
            path.write_text(json.dumps(token_data(2)), encoding="utf-8-sig")  # with a BOM
            self.assertEqual(len(safety.load_token_file(path)), 2)
            path.write_text("{not json", encoding="utf-8")
            with self.assertRaises(safety.UnsafeConfig):
                safety.load_token_file(path)
            with self.assertRaises(safety.UnsafeConfig) as caught:
                safety.load_token_file(Path(folder) / "missing.json")
            self.assertNotIn(folder, str(caught.exception))  # only the file name is mentioned


class IdentityCheckTests(SimpleTestCase):
    EMAIL = "member-000001@loadtest.invalid"

    def good(self, **changes):
        body = {"id": 1, "email": self.EMAIL, "role": "member", "needsOnboarding": False, "jaagoId": "JG-2026-0001"}
        body.update(changes)
        return body

    def test_the_right_account_passes(self):
        self.assertEqual(safety.check_identity(200, self.good(), self.EMAIL)[0], "ok")
        self.assertEqual(safety.check_identity(200, self.good(email=self.EMAIL.upper()), self.EMAIL)[0], "ok")

    def test_a_different_account_aborts_the_run(self):
        for body in (
            self.good(email="member-000002@loadtest.invalid"),  # another seeded member
            self.good(email="real.person@example.com"),  # a real account: the wrong database
            self.good(role="main_admin"), self.good(needsOnboarding=True), self.good(needsOnboarding=None),
            [], "ok", None,
        ):
            with self.subTest(body=str(body)[:50]):
                self.assertEqual(safety.check_identity(200, body, self.EMAIL)[0], "abort")

    def test_rejected_tokens_abort_the_run(self):
        for status in (401, 403):
            self.assertEqual(safety.check_identity(status, None, self.EMAIL)[0], "abort")

    def test_temporary_problems_only_stop_that_user(self):
        for status in (0, 429, 500, 502, 503, 404):
            self.assertEqual(safety.check_identity(status, None, self.EMAIL)[0], "skip")


class ParsingTests(SimpleTestCase):
    def test_csrf_and_refresh_bodies(self):
        self.assertEqual(safety.parse_csrf_body({"csrfToken": "abc"}), "abc")
        self.assertEqual(safety.parse_refresh_body({"accessToken": "xyz", "user": {}}), "xyz")
        for body in (None, [], {}, {"csrfToken": ""}, {"csrfToken": 5}, {"accessToken": None}):
            self.assertIsNone(safety.parse_csrf_body(body))
            self.assertIsNone(safety.parse_refresh_body(body))

    def test_slow_reads_only_judges_gets_outside_the_identity_check(self):
        rows = [
            ("member/profile/", "GET", 120.0), ("member/notifications/", "GET", 450.0),
            ("auth/me [identity check]", "GET", 900.0), ("member/profile/ (PATCH area)", "PATCH", 800.0),
            ("health/", "GET", None),
        ]
        self.assertEqual(safety.slow_reads(rows, 300), [("member/notifications/", 450.0)])


class TokenPoolTests(SimpleTestCase):
    def test_every_user_gets_a_different_account_and_extras_get_none(self):
        pool = tokens.TokenPool(safety.validate_token_data(token_data(3)))
        claimed = [pool.claim() for _ in range(3)]
        self.assertEqual(len({a.email for a in claimed}), 3)
        self.assertIsNone(pool.claim())
        self.assertEqual(pool.refused, 1)

    def test_peer_is_never_the_users_own_profile(self):
        pool = tokens.TokenPool(safety.validate_token_data(token_data(3)))
        for account in [pool.claim() for _ in range(3)]:
            self.assertNotEqual(pool.peer_profile_id(account), account.profile_id)
        single = tokens.TokenPool(safety.validate_token_data(token_data(1)))
        self.assertIsNone(single.peer_profile_id(single.claim()))


class EndpointPathTests(SimpleTestCase):
    """Every path the load test uses must exist in the real URLconf, with the /api/v1/ prefix and a view that
    implements the HTTP method the load test uses."""

    def test_every_path_resolves_to_a_view_with_the_method(self):
        self.assertEqual(set(safety.PATHS), set(safety.METHODS))
        for key in safety.PATHS:
            path = safety.api_path(key, id=1)
            with self.subTest(key=key, path=path):
                self.assertTrue(path.startswith("/api/v1/"), path)
                self.assertTrue(path.endswith("/"), path)
                view_class = resolve(path).func.view_class
                for method in safety.METHODS[key]:
                    self.assertTrue(hasattr(view_class, method.lower()), f"{view_class.__name__} has no {method}")

    def test_the_locustfile_only_uses_known_paths(self):
        source = (Path(__file__).resolve().parent / "locustfile.py").read_text(encoding="utf-8")
        compile(source, "locustfile.py", "exec")  # syntax check only; Locust is not started
        for key in set(__import__("re").findall(r'api_path\("([a-z_]+)"', source)):
            self.assertIn(key, safety.PATHS)
        self.assertNotIn("/api/v1/", source)  # paths are built only through safety.api_path
        self.assertFalse([p for p in safety.PATHS.values() if "admin" in p])  # member endpoints only (admin: later)
