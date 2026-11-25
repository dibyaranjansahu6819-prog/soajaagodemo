"""Locust load test for the SOA JAAGO backend (work plan v3 section 4 "Proof", Task 1.12).

Simulates signed-in MEMBERS using only endpoints that exist today (Person 1's apps). Run it only against a server
that uses the dedicated load-test database; see load_tests/README.md. It is never started automatically.

Safety, in short
  * LOADTEST_BASE_URL is required; non-local hosts must be listed in LOADTEST_ALLOWED_HOSTS and use https.
  * Tokens come from the git-ignored file written by `manage.py mint_loadtest_tokens` (seeded @loadtest.invalid members).
    A file older than LOADTEST_MAX_TOKEN_AGE_SECONDS (5 minutes) is refused: access tokens expire after 15 minutes.
  * Every virtual user's FIRST request is GET auth/me/. It must return that user's own seeded account, otherwise the
    user stops, and if the server clearly is not the load-test database the WHOLE run is aborted. No other task
    (and no write) runs before that check passes.
  * Distributed runs: every worker uses only its OWN slice of the accounts (never shared; refresh tokens are single-use).
  * Tokens are never logged or printed.
"""
import logging
import os
import random
import time
from datetime import datetime, timezone
from pathlib import Path

from locust import HttpUser, between, events, task
from locust.exception import StopUser
from locust.runners import WorkerRunner

try:
    from load_tests import safety, tokens
except ImportError:  # `locust -f load_tests/locustfile.py` puts this folder on sys.path instead
    import safety
    import tokens

log = logging.getLogger("loadtest")

try:
    CONFIG = safety.load_settings(os.environ, Path(__file__).resolve().parent / "tokens" / "loadtest_tokens.json")
    ACCOUNTS, CREATED_AT = safety.load_token_bundle(CONFIG.token_file)
except safety.UnsafeConfig as exc:
    raise SystemExit(f"Load test refused to start: {exc}") from None

STATE = {"aborted": False, "pool": None}
AREAS = ["North Zone", "South Zone", "East Zone", "West Zone", "Central Zone", "Old Town", "New Town"]
RETRY_AFTER_FAILED_REFRESH = 30  # seconds


def _json(response):
    try:
        return response.json()
    except ValueError:
        return None


def _now():
    return datetime.now(timezone.utc)


def _pool(environment):
    """This process's accounts: all of them for a single process, only its own slice for a distributed worker."""
    if STATE["pool"] is None:
        runner = environment.runner
        is_worker = isinstance(runner, WorkerRunner)
        STATE["pool"] = tokens.TokenPool(safety.select_accounts(
            ACCOUNTS, is_worker=is_worker, worker_index=runner.worker_index if is_worker else 0, workers=CONFIG.workers,
        ))
    return STATE["pool"]


def _fail_run(environment, reason):
    STATE["aborted"] = True
    log.error("ABORTING THE WHOLE RUN: %s", reason)
    environment.process_exit_code = 1
    if environment.runner is not None:
        environment.runner.quit()


class MemberUser(HttpUser):
    """A signed-in, onboarded member: read-heavy, with a few small writes on their own seeded account."""

    host = CONFIG.base_url
    weight = 99
    wait_time = between(CONFIG.wait_min, CONFIG.wait_max)

    # ------------------------------------------------------------------ start-up: identity check FIRST
    def on_start(self):
        if STATE["aborted"]:
            raise StopUser()
        try:
            pool = _pool(self.environment)
            age = safety.ensure_fresh(CREATED_AT, _now(), CONFIG.max_token_age_seconds)
        except safety.UnsafeConfig as exc:
            _fail_run(self.environment, str(exc))
            raise StopUser() from None
        self.account = pool.claim()
        if self.account is None:
            log.warning("More virtual users than accounts for this process: this user stops (mint more with --users).")
            raise StopUser()
        self.rng = random.Random()
        self.verified = False
        self.csrf = None  # (token, cookie value), fetched once and reused for every refresh
        self.refresh_failures = 0
        self.client.headers["Accept"] = "application/json"
        self.client.headers["Authorization"] = "Bearer " + self.account.access  # never logged
        # Spread the first refresh over the interval (no herd) but always before THIS token expires.
        self.refresh_deadline = time.monotonic() + safety.first_refresh_delay(
            self.rng, CONFIG.refresh_after_seconds, age, CONFIG.access_lifetime_seconds
        )
        self.disclaimer_version = None
        self.peer_profile_id = pool.peer_profile_id(self.account)
        self._verify_identity()

    def _verify_identity(self):
        with self.client.get(
            safety.api_path("me"), name="auth/me [identity check]", catch_response=True
        ) as response:
            outcome, message = safety.check_identity(response.status_code, _json(response), self.account.email)
            if outcome == "ok":
                response.success()
            else:
                response.failure(message)
        if outcome == "ok":
            self.verified = True
            return
        if outcome == "abort":
            _fail_run(self.environment, message)
        raise StopUser()

    # ------------------------------------------------------------------ session upkeep (real refresh flow)
    def _refresh_if_due(self):
        if time.monotonic() >= self.refresh_deadline:
            self._refresh_session()

    def _refresh_session(self):
        outcome = self._try_refresh()
        if outcome == "ok":
            self.refresh_failures = 0
            self.refresh_deadline = time.monotonic() + safety.next_refresh_delay(self.rng, CONFIG.refresh_after_seconds)
            return
        self.refresh_deadline = time.monotonic() + RETRY_AFTER_FAILED_REFRESH
        if outcome == "permanent":
            self.refresh_failures += 1
            if self.refresh_failures >= CONFIG.max_refresh_failures:
                log.error("A user gives up after %d permanent refresh failures (its session cannot be renewed).",
                          self.refresh_failures)
                raise StopUser()

    def _fetch_csrf(self):
        self.client.cookies.clear()  # cookies are passed explicitly: no cookie-jar domain surprises
        with self.client.get(safety.api_path("csrf"), name="auth/csrf", catch_response=True) as response:
            token = safety.parse_csrf_body(_json(response))
            cookie = response.cookies.get(CONFIG.csrf_cookie_name)
            if response.status_code == 200 and token and cookie:
                response.success()
                return token, cookie
            response.failure(f"csrf failed ({response.status_code})")
        return None

    def _try_refresh(self):
        """POST auth/refresh/ with the refresh cookie, the CSRF cookie + header and an Origin.

        Returns "ok", "permanent" (the server rejected our token: 401, or 403 even with a fresh CSRF pair) or
        "transient" (throttled, server error, network): only permanent failures count towards giving up."""
        for attempt in (1, 2):
            if self.csrf is None:
                self.csrf = self._fetch_csrf()
                if self.csrf is None:
                    return "transient"
            token, cookie = self.csrf
            headers = {
                "X-CSRFToken": token,
                "Origin": CONFIG.origin,
                "Cookie": f"{CONFIG.csrf_cookie_name}={cookie}; {CONFIG.refresh_cookie_name}={self.account.refresh}",
            }
            self.client.cookies.clear()
            with self.client.post(
                safety.api_path("refresh"), headers=headers, name="auth/refresh", catch_response=True
            ) as response:
                status = response.status_code
                access = safety.parse_refresh_body(_json(response))
                new_refresh = response.cookies.get(CONFIG.refresh_cookie_name)
                if status == 200 and access and new_refresh:
                    self.account.access, self.account.refresh = access, new_refresh
                    self.client.headers["Authorization"] = "Bearer " + access
                    response.success()
                    return "ok"
                response.failure(f"refresh failed ({status})")
            if status == 403 and attempt == 1:
                self.csrf = None  # the CSRF pair was refused: fetch a new one and try once more
                continue
            return "permanent" if status in (401, 403) else "transient"
        return "permanent"

    # ------------------------------------------------------------------ one request, judged
    def _call(self, method, path, name, *, expected=(200,), json=None):
        if STATE["aborted"] or not self.verified:
            raise StopUser()  # nothing runs before the identity check, nothing runs after an abort
        self._refresh_if_due()
        with self.client.request(method, path, name=name, json=json, catch_response=True) as response:
            status = response.status_code
            if status in expected:
                response.success()
            elif status == 429:
                response.failure("429 throttled")
            elif status == 401:
                response.failure("401 unauthorised")
                self.refresh_deadline = 0  # the access token may have expired: refresh before the next call
            else:
                response.failure(f"unexpected status {status} (expected {'/'.join(map(str, expected))})")
        return response

    # ------------------------------------------------------------------ read-heavy traffic (weights are relative)
    @task(30)
    def notifications_poll(self):
        self._call("GET", safety.api_path("notifications"), "member/notifications/")

    @task(5)
    def notifications_unread(self):
        self._call("GET", safety.api_path("notifications") + "?unread=true", "member/notifications/?unread=true")

    @task(20)
    def whoami(self):
        self._call("GET", safety.api_path("me"), "auth/me")

    @task(20)
    def own_profile(self):
        self._call("GET", safety.api_path("profile"), "member/profile/")

    @task(8)
    def trust_status(self):
        self._call("GET", safety.api_path("trust"), "member/trust/")

    @task(8)
    def disclaimer_status(self):
        response = self._call("GET", safety.api_path("disclaimer"), "member/disclaimer/")
        body = _json(response)
        if response.status_code == 200 and isinstance(body, dict) and type(body.get("currentVersion")) is int:
            self.disclaimer_version = body["currentVersion"]

    @task(4)
    def own_profile_by_id(self):
        self._call(
            "GET", safety.api_path("profile_detail", id=self.account.profile_id), "members/<id>/profile/ (own)"
        )

    @task(2)
    def other_members_profile_is_refused(self):
        """Another member's profile must answer 403. A 200 would be an access-control failure and is reported."""
        if self.peer_profile_id is None:
            return
        self._call(
            "GET", safety.api_path("profile_detail", id=self.peer_profile_id),
            "members/<id>/profile/ (other member, expect 403)", expected=(403,),
        )

    # ------------------------------------------------------------------ small writes on the user's OWN seeded account
    @task(2)
    def update_area(self):
        self._call(
            "PATCH", safety.api_path("profile"), "member/profile/ (PATCH area)", json={"area": random.choice(AREAS)}
        )

    @task(3)
    def mark_notifications_read(self):
        self._call("POST", safety.api_path("read_all"), "member/notifications/read-all/", json={})

    @task(1)
    def accept_disclaimer(self):
        if self.disclaimer_version is None:
            self.disclaimer_status()
        if self.disclaimer_version is None:
            return
        self._call(
            "POST", safety.api_path("disclaimer"), "member/disclaimer/ (accept)", expected=(200, 201),
            json={
                "version": self.disclaimer_version,
                "guidelines": True,
                "privacyPolicy": True,
                "recordsKept": True,
            },
        )


class HealthProbeUser(HttpUser):
    """The anonymous load-balancer probe. Needs no account."""

    host = CONFIG.base_url
    weight = 1
    wait_time = between(5, 15)

    @task
    def health(self):
        with self.client.get(safety.api_path("health"), name="health/", catch_response=True) as response:
            if response.status_code == 200:
                response.success()
            else:
                response.failure(f"health answered {response.status_code}")


# ---------------------------------------------------------------------- run lifecycle
@events.test_start.add_listener
def _on_test_start(environment, **_kwargs):
    """Refuse a stale token file or an unknown worker slice BEFORE any user starts."""
    STATE["aborted"] = False
    STATE["pool"] = None
    try:
        safety.ensure_fresh(CREATED_AT, _now(), CONFIG.max_token_age_seconds)
        pool = _pool(environment)
    except safety.UnsafeConfig as exc:
        _fail_run(environment, str(exc))
        return
    log.info("Load test against %s: this process has %d of %d minted accounts (members only; admin and other apps "
             "are not tested).", CONFIG.base_url, pool.size, len(ACCOUNTS))
    target = getattr(environment.runner, "target_user_count", None)
    if target and not isinstance(environment.runner, WorkerRunner) and target > pool.size:
        log.warning("Requested %d users but only %d accounts were minted: the extra users will stop.", target, pool.size)


@events.quitting.add_listener
def _on_quitting(environment, **_kwargs):
    """Pass/fail from work plan v3 section 4: no errors, and read p95 under the limit (300 ms by default)."""
    stats = environment.stats
    problems = []
    if STATE["aborted"]:
        problems.append("run was aborted by a safety check")
    if stats.total.num_failures:
        problems.append(f"{stats.total.num_failures} failed requests (429 throttled responses count as failures)")
    rows = [
        (entry.name, entry.method, entry.get_response_time_percentile(0.95))
        for entry in stats.entries.values() if entry.num_requests
    ]
    for name, p95 in safety.slow_reads(rows, CONFIG.read_p95_limit_ms):
        problems.append(f"{name}: p95 {p95:.0f} ms is over {CONFIG.read_p95_limit_ms:.0f} ms")
    if problems:
        environment.process_exit_code = 1
        for problem in problems:
            log.error("LOAD TEST FAILED: %s", problem)
    else:
        log.info("Load test passed: no failures, read p95 within %.0f ms.", CONFIG.read_p95_limit_ms)
