"""Safety checks and pure helpers for the Locust load test. No Django, no network, no secrets.

Everything the locustfile decides about WHERE it may run, WHICH tokens it may use and WHETHER the server
answered as the load-test database lives here so it can be unit tested (load_tests/test_safety.py).
"""
import json
import re
from dataclasses import dataclass, field
from datetime import datetime
from pathlib import Path
from urllib.parse import urlparse

API_PREFIX = "/api/v1"
EMAIL_DOMAIN = "loadtest.invalid"
MAX_ACCOUNTS = 5000
FILE_VERSION = 1
REFRESH_MARGIN_SECONDS = 60  # a token is always refreshed at least this long before it would expire
LOCAL_HOSTS = {"localhost", "127.0.0.1", "::1"}

# Every endpoint the load test calls, relative to API_PREFIX. test_safety.py checks each against the real URLconf.
PATHS = {
    "health": "/health/",
    "me": "/auth/me/",
    "csrf": "/auth/csrf/",
    "refresh": "/auth/refresh/",
    "profile": "/member/profile/",
    "profile_detail": "/members/{id}/profile/",
    "notifications": "/member/notifications/",
    "read_all": "/member/notifications/read-all/",
    "trust": "/member/trust/",
    "disclaimer": "/member/disclaimer/",
}
# method used by the load test for each path key (also verified against the views)
METHODS = {
    "health": ["GET"], "me": ["GET"], "csrf": ["GET"], "refresh": ["POST"],
    "profile": ["GET", "PATCH"], "profile_detail": ["GET"], "notifications": ["GET"],
    "read_all": ["POST"], "trust": ["GET"], "disclaimer": ["GET", "POST"],
}


class UnsafeConfig(Exception):
    """The load test refuses to start. Messages never contain tokens or credentials."""


def api_path(key: str, **parts) -> str:
    return API_PREFIX + PATHS[key].format(**parts)


# --------------------------------------------------------------------------- where it may run
def validate_base_url(raw: str, allowed_hosts_raw: str = "") -> str:
    """Return the normalised base URL (scheme://host[:port]) or raise UnsafeConfig.

    localhost / 127.0.0.1 are always fine. Any other host must be named EXACTLY in LOADTEST_ALLOWED_HOSTS and be
    https. There is no default and no wildcard: a remote run is always a deliberate, explicit decision.
    """
    raw = (raw or "").strip()
    if not raw:
        raise UnsafeConfig("LOADTEST_BASE_URL is required (for example http://localhost:8000).")
    parsed = urlparse(raw)
    if parsed.scheme not in {"http", "https"} or not parsed.hostname:
        raise UnsafeConfig("LOADTEST_BASE_URL must be an http(s) URL with a host.")
    if parsed.username or parsed.password or parsed.query or parsed.fragment or parsed.path not in {"", "/"}:
        raise UnsafeConfig("LOADTEST_BASE_URL must be only scheme://host[:port] (no credentials, path or query).")
    host = parsed.hostname.lower()
    if host not in LOCAL_HOSTS:
        allowed = {h.strip().lower() for h in (allowed_hosts_raw or "").split(",") if h.strip()}
        if "*" in allowed or any("*" in h for h in allowed):
            raise UnsafeConfig("LOADTEST_ALLOWED_HOSTS must list exact host names (no wildcards).")
        if host not in allowed:
            raise UnsafeConfig(
                f"Host {host!r} is not local and not listed in LOADTEST_ALLOWED_HOSTS. "
                "Remote runs must name the staging host explicitly."
            )
        if parsed.scheme != "https":
            raise UnsafeConfig("A remote load-test host must use https.")
    netloc = f"[{host}]" if ":" in host else host
    if parsed.port:
        netloc += f":{parsed.port}"
    return f"{parsed.scheme}://{netloc}"


@dataclass(frozen=True)
class Settings:
    base_url: str
    token_file: Path
    origin: str
    wait_min: float
    wait_max: float
    refresh_after_seconds: float
    read_p95_limit_ms: float
    csrf_cookie_name: str
    refresh_cookie_name: str
    workers: int  # number of Locust worker processes; 0 = not set (only valid for a single, non-distributed process)
    max_token_age_seconds: float  # refuse to start with a token file older than this
    access_lifetime_seconds: float  # the server's access-token lifetime (15 minutes by default)
    max_refresh_failures: int  # consecutive permanent refresh failures before a user gives up


def _number(environ, name, default, low, high) -> float:
    raw = (environ.get(name) or "").strip()
    try:
        value = float(raw) if raw else float(default)
    except ValueError:
        raise UnsafeConfig(f"{name} must be a number.") from None
    if not low <= value <= high:
        raise UnsafeConfig(f"{name} must be between {low} and {high}.")
    return value


def load_settings(environ, default_token_file: Path) -> Settings:
    base_url = validate_base_url(environ.get("LOADTEST_BASE_URL", ""), environ.get("LOADTEST_ALLOWED_HOSTS", ""))
    origin = (environ.get("LOADTEST_ORIGIN") or "http://localhost:5173").strip().rstrip("/")
    parsed = urlparse(origin)
    if parsed.scheme not in {"http", "https"} or not parsed.hostname or parsed.path or parsed.query:
        raise UnsafeConfig("LOADTEST_ORIGIN must look like https://host[:port] (an origin in CSRF_TRUSTED_ORIGINS).")
    wait_min = _number(environ, "LOADTEST_WAIT_MIN", 3, 0.1, 600)
    wait_max = _number(environ, "LOADTEST_WAIT_MAX", 10, 0.1, 600)
    if wait_max < wait_min:
        raise UnsafeConfig("LOADTEST_WAIT_MAX must not be below LOADTEST_WAIT_MIN.")
    refresh_after = _number(environ, "LOADTEST_REFRESH_AFTER_SECONDS", 720, 60, 840)  # access lives 15 min
    lifetime = _number(environ, "LOADTEST_ACCESS_LIFETIME_SECONDS", 900, 120, 86400)
    if refresh_after > lifetime - REFRESH_MARGIN_SECONDS:
        raise UnsafeConfig("LOADTEST_REFRESH_AFTER_SECONDS must leave at least 60 s before the access token expires.")
    return Settings(
        base_url=base_url,
        token_file=Path(environ.get("LOADTEST_TOKEN_FILE") or default_token_file),
        origin=origin,
        wait_min=wait_min,
        wait_max=wait_max,
        refresh_after_seconds=refresh_after,
        read_p95_limit_ms=_number(environ, "LOADTEST_READ_P95_MS", 300, 1, 60000),  # work plan v3 section 4
        csrf_cookie_name=(environ.get("LOADTEST_CSRF_COOKIE") or "jaago_csrf").strip(),
        refresh_cookie_name=(environ.get("LOADTEST_REFRESH_COOKIE") or "jaago_refresh").strip(),
        workers=int(_number(environ, "LOADTEST_WORKERS", 0, 0, 256)),
        max_token_age_seconds=_number(environ, "LOADTEST_MAX_TOKEN_AGE_SECONDS", 300, 30, 800),
        access_lifetime_seconds=lifetime,
        max_refresh_failures=int(_number(environ, "LOADTEST_MAX_REFRESH_FAILURES", 3, 1, 20)),
    )


# --------------------------------------------------------------------------- which tokens it may use
@dataclass
class Account:
    email: str
    user_id: int
    profile_id: int
    access: str = field(repr=False)  # repr=False: a stray log line can never print a credential
    refresh: str = field(repr=False)


def validate_token_data(data) -> list[Account]:
    if not isinstance(data, dict) or data.get("version") != FILE_VERSION:
        raise UnsafeConfig("The token file is not in the expected format (re-run mint_loadtest_tokens).")
    database = str(data.get("database") or "")
    if "loadtest" not in re.sub(r"[^a-z0-9]", "", database.lower()):
        raise UnsafeConfig("The token file was not created for a load-test database. Refusing to use it.")
    users = data.get("users")
    if not isinstance(users, list) or not 1 <= len(users) <= MAX_ACCOUNTS:
        raise UnsafeConfig(f"The token file must contain 1 to {MAX_ACCOUNTS} accounts.")
    accounts, emails, profiles = [], set(), set()
    for entry in users:
        try:
            email = str(entry["email"]).lower()
            user_id, profile_id = entry["userId"], entry["profileId"]
            access, refresh = entry["access"], entry["refresh"]
        except (KeyError, TypeError):
            raise UnsafeConfig("The token file has a malformed account entry.") from None
        if not email.endswith("@" + EMAIL_DOMAIN):
            raise UnsafeConfig("The token file contains an account that is not a seeded load-test member.")
        if type(user_id) is not int or type(profile_id) is not int or not isinstance(access, str) or not isinstance(refresh, str) \
                or not access or not refresh:
            raise UnsafeConfig("The token file has a malformed account entry.")
        if email in emails or profile_id in profiles:
            raise UnsafeConfig("The token file contains a duplicate account.")
        emails.add(email)
        profiles.add(profile_id)
        accounts.append(Account(email, user_id, profile_id, access, refresh))
    return accounts


def _read_json(path: Path):
    try:
        with open(path, encoding="utf-8-sig") as handle:  # tolerate a BOM added by a Windows editor
            return json.load(handle)
    except FileNotFoundError:
        raise UnsafeConfig(f"Token file {Path(path).name} not found. Run mint_loadtest_tokens first.") from None
    except (OSError, ValueError):
        raise UnsafeConfig("The token file could not be read as JSON.") from None


def load_token_file(path: Path) -> list[Account]:
    return validate_token_data(_read_json(path))


def parse_created_at(value) -> datetime:
    try:
        created = datetime.fromisoformat(str(value))
    except ValueError:
        raise UnsafeConfig("The token file has no valid creation time (re-run mint_loadtest_tokens).") from None
    if created.tzinfo is None:
        raise UnsafeConfig("The token file creation time has no time zone (re-run mint_loadtest_tokens).")
    return created


def load_token_bundle(path: Path) -> tuple[list[Account], datetime]:
    """(accounts, when the tokens were minted)."""
    data = _read_json(path)
    return validate_token_data(data), parse_created_at(data.get("createdAt") if isinstance(data, dict) else None)


def ensure_fresh(created_at: datetime, now: datetime, max_age_seconds: float) -> float:
    """Return the token age in seconds, or raise: access tokens expire after 15 minutes, so an old file cannot start a
    run. Refreshing first is NOT an option: a refresh writes to whatever server it reaches before that server is
    proven to be the load-test database, so staleness is judged locally, from the file's own timestamp."""
    age = (now - created_at).total_seconds()
    if age < -120:
        raise UnsafeConfig("The token file claims to be from the future: check this machine's clock.")
    if age > max_age_seconds:
        raise UnsafeConfig(
            f"The token file is {age / 60:.1f} minutes old (limit {max_age_seconds / 60:.1f}). "
            "Run mint_loadtest_tokens again right before the load test."
        )
    return max(age, 0.0)


# --------------------------------------------------------------------------- refresh timing (no thundering herd)
def first_refresh_delay(rng, base_seconds: float, age_seconds: float, lifetime_seconds: float) -> float:
    """When a user first refreshes, counted from the run start: spread randomly over 40-100% of the base interval so
    3,000 users do not all refresh in the same minute, but never later than 60 s before THIS token expires."""
    cap = lifetime_seconds - max(age_seconds, 0.0) - REFRESH_MARGIN_SECONDS
    return max(5.0, min(base_seconds * rng.uniform(0.4, 1.0), cap))


def next_refresh_delay(rng, base_seconds: float) -> float:
    """Later refreshes (the new token is fresh): 85-100% of the base interval, so the spread never collapses."""
    return base_seconds * rng.uniform(0.85, 1.0)


# --------------------------------------------------------------------------- distributed workers: disjoint accounts
def account_slice(accounts: list, worker_index: int, workers: int) -> list:
    """Worker `worker_index` of `workers` gets its OWN contiguous block. Blocks never overlap, whatever happens."""
    if workers < 1 or worker_index < 0:
        raise UnsafeConfig("A worker needs LOADTEST_WORKERS (>= 1) and a worker index (>= 0).")
    size = -(-len(accounts) // workers)  # ceiling division
    return accounts[worker_index * size:(worker_index + 1) * size]


def select_accounts(accounts: list, *, is_worker: bool, worker_index: int, workers: int) -> list:
    """The accounts THIS Locust process may use. A single (non-distributed) process uses all of them; a distributed
    worker uses only its slice, and refuses to run when it cannot know its slice (never guesses, never overlaps)."""
    if not is_worker:
        return accounts
    if workers < 1:
        raise UnsafeConfig("Distributed run: set LOADTEST_WORKERS to the number of worker processes (same on every worker).")
    if worker_index < 0:
        raise UnsafeConfig("Distributed run: the master did not give this worker an index (use a current Locust).")
    chosen = account_slice(accounts, worker_index, workers)
    if not chosen:
        raise UnsafeConfig(
            f"This worker (index {worker_index}) has no accounts with LOADTEST_WORKERS={workers}. "
            "A restarted worker gets a new index: restart the whole run instead."
        )
    return chosen


# --------------------------------------------------------------------------- reading server answers (pure)
def check_identity(status: int, body, expected_email: str):
    """Judge the answer of GET auth/me/. Returns ("ok" | "abort" | "skip", message).

    abort = this server is NOT serving the load-test data (or does not accept these tokens): stop the whole run.
    skip  = a temporary problem (throttled, server error, network): stop only this virtual user.
    """
    if status in (401, 403):
        return "abort", f"auth/me answered {status}: these tokens are not accepted here (wrong server, database or SECRET_KEY?)"
    if status == 200:
        if not isinstance(body, dict):
            return "abort", "auth/me did not return a JSON object"
        email = str(body.get("email") or "").lower()
        if email != expected_email.lower() or not email.endswith("@" + EMAIL_DOMAIN):
            return "abort", "auth/me returned a different account: the server is not using the load-test database"
        if body.get("role") != "member" or body.get("needsOnboarding") is not False:
            return "abort", "auth/me shows an account that is not an onboarded member"
        return "ok", ""
    return "skip", f"auth/me answered {status}"


def parse_csrf_body(body):
    token = body.get("csrfToken") if isinstance(body, dict) else None
    return token if isinstance(token, str) and token else None


def parse_refresh_body(body):
    token = body.get("accessToken") if isinstance(body, dict) else None
    return token if isinstance(token, str) and token else None


def slow_reads(rows, limit_ms: float):
    """rows: (name, method, p95_ms). Names of GET endpoints (identity check excluded) whose p95 is over the limit."""
    return [
        (name, p95) for name, method, p95 in rows
        if method == "GET" and "identity check" not in name and p95 is not None and p95 > limit_ms
    ]
