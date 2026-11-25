"""Unit tests for distributed-worker account slices, refresh timing and token freshness. No Locust run, no network."""
import importlib.util
import json
import random
import tempfile
from datetime import datetime, timedelta, timezone
from pathlib import Path

from django.test import SimpleTestCase

from load_tests import safety

DEFAULT_FILE = Path("tokens") / "loadtest_tokens.json"


def token_data(count=3, **top):
    users = [
        {"email": f"member-{i:06d}@loadtest.invalid", "userId": 100 + i, "profileId": 200 + i,
         "access": f"access-{i}", "refresh": f"refresh-{i}"}
        for i in range(1, count + 1)
    ]
    data = {"version": 1, "database": "jaago_loadtest", "createdAt": "x", "users": users}
    data.update(top)
    return data


class AccountSliceTests(SimpleTestCase):
    def accounts(self, n):
        return safety.validate_token_data(token_data(n))

    def test_slices_are_disjoint_and_cover_everything(self):
        for n, workers in ((10, 3), (3000, 4), (7, 7), (5, 8), (1, 1), (100, 12)):
            accounts = self.accounts(n)
            with self.subTest(accounts=n, workers=workers):
                slices = [safety.account_slice(accounts, i, workers) for i in range(workers)]
                emails = [a.email for chunk in slices for a in chunk]
                self.assertEqual(len(emails), len(set(emails)))  # never shared between workers
                self.assertEqual(sorted(emails), sorted(a.email for a in accounts))  # nothing lost

    def test_a_3000_account_file_gives_each_of_4_workers_750(self):
        accounts = self.accounts(3000)
        self.assertEqual([len(safety.account_slice(accounts, i, 4)) for i in range(4)], [750] * 4)

    def test_a_worker_index_beyond_the_worker_count_gets_nothing(self):
        self.assertEqual(safety.account_slice(self.accounts(10), 4, 4), [])

    def test_invalid_arguments_are_refused(self):
        for index, workers in ((-1, 2), (0, 0), (0, -3)):
            with self.subTest(index=index, workers=workers), self.assertRaises(safety.UnsafeConfig):
                safety.account_slice(self.accounts(4), index, workers)

    def test_a_single_process_uses_every_account(self):
        accounts = self.accounts(5)
        self.assertEqual(safety.select_accounts(accounts, is_worker=False, worker_index=0, workers=0), accounts)

    def test_a_worker_uses_only_its_slice(self):
        accounts = self.accounts(10)
        mine = safety.select_accounts(accounts, is_worker=True, worker_index=1, workers=2)
        self.assertEqual([a.email for a in mine], [a.email for a in accounts[5:]])

    def test_a_worker_never_guesses(self):
        accounts = self.accounts(10)
        for kwargs in (
            {"worker_index": 0, "workers": 0},   # LOADTEST_WORKERS not set
            {"worker_index": -1, "workers": 2},  # the master gave no index
            {"worker_index": 2, "workers": 2},   # a restarted worker has a new, too-high index
        ):
            with self.subTest(**kwargs), self.assertRaises(safety.UnsafeConfig):
                safety.select_accounts(accounts, is_worker=True, **kwargs)


class LocustApiTests(SimpleTestCase):
    """The slicing code relies on these Locust attributes (checked against the installed 2.x); fail loudly if an
    upgrade removes them."""

    def test_the_runner_attributes_the_locustfile_uses_exist(self):
        # The installed source is READ, not imported: importing locust monkey-patches threads (gevent) and would
        # break Django's test process.
        spec = importlib.util.find_spec("locust")
        self.assertIsNotNone(spec, "locust is not installed in this environment")
        source = (Path(spec.origin).parent / "runners.py").read_text(encoding="utf-8")
        worker = source[source.index("class WorkerRunner"):]
        self.assertIn("worker_index = -1", worker)  # unknown until the master's ack arrives
        self.assertIn('self.worker_index = msg.data["index"]', worker)  # set from the master's ack
        local_start = source.index("class LocalRunner")
        self.assertIn("self.worker_index = 0", source[local_start:local_start + 2500])  # a single process is "worker 0"
        self.assertIn("def get_worker_index", source)
        self.assertIn("def quit(self)", source)


class RefreshTimingTests(SimpleTestCase):
    def test_first_refreshes_are_spread_not_herded(self):
        rng = random.Random(1)
        delays = [safety.first_refresh_delay(rng, 720, 0, 900) for _ in range(3000)]
        self.assertTrue(all(288 <= d <= 720 for d in delays))
        minutes = [int(d // 60) for d in delays]
        self.assertGreaterEqual(len(set(minutes)), 6)  # spread over many different minutes
        self.assertLess(max(minutes.count(m) for m in set(minutes)), 3000 / 3)  # no minute carries a third of all users

    def test_a_token_is_refreshed_before_it_expires_whatever_its_age(self):
        rng = random.Random(2)
        for age in (0, 120, 290, 300):
            delays = [safety.first_refresh_delay(rng, 720, age, 900) for _ in range(500)]
            self.assertTrue(all(d <= 900 - age - safety.REFRESH_MARGIN_SECONDS + 1e-9 for d in delays), age)
        self.assertGreaterEqual(safety.first_refresh_delay(rng, 720, 899, 900), 5.0)  # never zero or negative

    def test_later_refreshes_stay_inside_the_interval(self):
        rng = random.Random(3)
        delays = [safety.next_refresh_delay(rng, 720) for _ in range(1000)]
        self.assertTrue(all(612 <= d <= 720 for d in delays))
        self.assertGreater(max(delays) - min(delays), 60)  # still jittered

    def test_the_default_interval_is_always_safe_for_the_default_lifetime(self):
        config = safety.load_settings({"LOADTEST_BASE_URL": "http://localhost:8000"}, DEFAULT_FILE)
        self.assertLessEqual(config.refresh_after_seconds, config.access_lifetime_seconds - safety.REFRESH_MARGIN_SECONDS)


class FreshnessTests(SimpleTestCase):
    NOW = datetime(2026, 11, 22, 12, 0, 0, tzinfo=timezone.utc)

    def at(self, seconds_ago):
        return (self.NOW - timedelta(seconds=seconds_ago)).isoformat()

    def test_a_recent_file_is_accepted_and_the_age_returned(self):
        created = safety.parse_created_at(self.at(120))
        self.assertAlmostEqual(safety.ensure_fresh(created, self.NOW, 300), 120)

    def test_an_old_file_is_refused_with_a_clear_message(self):
        with self.assertRaisesMessage(safety.UnsafeConfig, "Run mint_loadtest_tokens again"):
            safety.ensure_fresh(safety.parse_created_at(self.at(301)), self.NOW, 300)

    def test_a_future_timestamp_is_refused(self):
        with self.assertRaises(safety.UnsafeConfig):
            safety.ensure_fresh(safety.parse_created_at(self.at(-3600)), self.NOW, 300)

    def test_bad_timestamps_are_refused(self):
        for value in (None, "", "yesterday", "2026-11-22T12:00:00"):  # the last one has no time zone
            with self.subTest(value=value), self.assertRaises(safety.UnsafeConfig):
                safety.parse_created_at(value)

    def test_the_bundle_loader_returns_accounts_and_time(self):
        data = token_data(2, createdAt=self.at(10))
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / "t.json"
            path.write_text(json.dumps(data), encoding="utf-8")
            accounts, created = safety.load_token_bundle(path)
            self.assertEqual((len(accounts), created.tzinfo is not None), (2, True))
            path.write_text(json.dumps({**data, "createdAt": "x"}), encoding="utf-8")
            with self.assertRaises(safety.UnsafeConfig):
                safety.load_token_bundle(path)
            path.write_text("[]", encoding="utf-8")
            with self.assertRaises(safety.UnsafeConfig):
                safety.load_token_bundle(path)


class NewSettingsTests(SimpleTestCase):
    def load(self, **env):
        return safety.load_settings({"LOADTEST_BASE_URL": "http://localhost:8000", **env}, DEFAULT_FILE)

    def test_defaults_keep_the_pdf_threshold(self):
        config = self.load()
        self.assertEqual((config.workers, config.max_token_age_seconds, config.access_lifetime_seconds,
                          config.max_refresh_failures), (0, 300, 900, 3))
        self.assertEqual(config.read_p95_limit_ms, 300)  # work plan v3 section 4

    def test_values_are_read_and_validated(self):
        self.assertEqual(self.load(LOADTEST_WORKERS="4").workers, 4)
        self.assertEqual(self.load(LOADTEST_MAX_REFRESH_FAILURES="5").max_refresh_failures, 5)
        for env in ({"LOADTEST_WORKERS": "-1"}, {"LOADTEST_WORKERS": "x"}, {"LOADTEST_WORKERS": "999"},
                    {"LOADTEST_MAX_TOKEN_AGE_SECONDS": "5"}, {"LOADTEST_MAX_TOKEN_AGE_SECONDS": "900"},
                    {"LOADTEST_MAX_REFRESH_FAILURES": "0"}, {"LOADTEST_ACCESS_LIFETIME_SECONDS": "60"},
                    {"LOADTEST_ACCESS_LIFETIME_SECONDS": "300"}):  # a 720 s refresh interval no longer fits a 300 s token
            with self.subTest(env=env), self.assertRaises(safety.UnsafeConfig):
                self.load(**env)

    def test_the_locustfile_uses_the_new_safeguards(self):
        source = (Path(__file__).resolve().parent / "locustfile.py").read_text(encoding="utf-8")
        compile(source, "locustfile.py", "exec")
        for needed in ("select_accounts", "first_refresh_delay", "next_refresh_delay", "ensure_fresh",
                       "max_refresh_failures", "WorkerRunner"):
            self.assertIn(needed, source)
