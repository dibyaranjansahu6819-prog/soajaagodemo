# Load test (Task 1.12)

Locust test for the SOA JAAGO backend, following work plan v3 section 4 ("Proof"): 100,000 seeded members, 2x the
expected peak (the plan's 1,500 people at once, so **3,000 concurrent users**), reads under 300 ms (95th percentile),
no errors. The plan sets no requests-per-second target, so none is imposed: the pace is the (configurable) wait
between a user's requests.

**It simulates signed-in members only**, using endpoints that exist today (Person 1's apps):
`auth/me`, `member/profile` (GET and a small PATCH), `member/notifications` (+ read-all), `member/trust`,
`member/disclaimer`, `members/<id>/profile` (own, and another member's which must answer 403), `auth/csrf` +
`auth/refresh`, and `health`. Not covered yet: the admin directory, and everything in Persons 2 and 3's apps, so a pass
shows that Person 1's slice copes with 2x peak, not the whole backend.

Never run it against production or your normal development database. Nothing here is started automatically.

## How the safety works
| Layer | What it does |
|---|---|
| `LOADTEST_BASE_URL` | Required, no default. `localhost`/`127.0.0.1` are fine. Any other host must be listed **exactly** in `LOADTEST_ALLOWED_HOSTS` and use `https`. |
| Seeded accounts only | Tokens are minted only for `@loadtest.invalid` members seeded by `seed_loadtest_members` into the `loadtest` database. |
| Identity check | Every virtual user's first request is `GET /api/v1/auth/me/`; it must return that user's own seeded account. If the server is not serving the load-test data, the **whole run aborts** before any other request or write. |
| Fresh tokens only | A token file older than 5 minutes (`LOADTEST_MAX_TOKEN_AGE_SECONDS`) is refused: access tokens expire after 15 minutes. The run does not "fix" a stale file by refreshing first, because a refresh writes to whatever server it reaches before that server is proven to be the load-test database. |
| One account per user | One account per virtual user, never shared. In a distributed run every worker uses only its own slice (see below). |
| `config.settings_loadtest` | Makes the server under test use `LOADTEST_DATABASE_URL` as its only database (no `db.sqlite3` fallback). |
| Tokens | Written to `load_tests/tokens/` (git- and docker-ignored, owner-only permissions), never printed or logged. |

## One-time setup (dev settings, from `backend/`)
Put `LOADTEST_DATABASE_URL` in `.env` (a direct PostgreSQL URL to the `jaago_loadtest` database, not PgBouncer; see
`.env.example`). Each step is explicit, and `--dry-run` shows what would happen first.

```
python manage.py migrate --database=loadtest
python manage.py seed_loadtest_members --count 100000 --dry-run        # small counts first, then the real size
python manage.py seed_loadtest_members --count 100000 --confirm-database jaago_loadtest
```

Then, **right before every run** and in this order (the tokens are minted last because they expire):

```
python manage.py seed_loadtest_activity --users 3000 --dry-run
python manage.py seed_loadtest_activity --users 3000 --confirm-database jaago_loadtest
python manage.py mint_loadtest_tokens  --users 3000 --dry-run
python manage.py mint_loadtest_tokens  --users 3000 --confirm-database jaago_loadtest --overwrite
```

- `--users` is the number of simulated users: **one account per user, never shared**. Mint at least as many as the
  Locust `-u` value.
- Members are **spread evenly across the whole seeded population** (for 3,000 of 100,000 about every 34th member), not
  just the first ones, so the database is not served from a few hot rows. Use the same `--users` (and `--population`,
  if you give it) for `seed_loadtest_activity` and `mint_loadtest_tokens`: they pick the same members.
- `seed_loadtest_activity` gives each selected member 0, 1, 3, 6 or 12 synthetic notifications (older ones read) and makes
  20% of them trusted (`--trusted-percent`) through a valid vouch chain of several links that ends at one inert root
  admin (`loadtest-admin@loadtest.invalid`, no password, cannot sign in). It creates no members, only loadtest rows, and
  is safe to rerun.
- Refresh tokens are single-use and rotate, so mint again before every run.

## Run locally (small smoke test)
Terminal 1, the server under test (database = `jaago_loadtest` only). PowerShell:

```
$env:DJANGO_SETTINGS_MODULE = "config.settings_loadtest"
python manage.py runserver 127.0.0.1:8000 --noreload
```

Terminal 2, Locust from `backend/`:

```
$env:LOADTEST_BASE_URL = "http://127.0.0.1:8000"
.\.venv\Scripts\locust.exe -f load_tests\locustfile.py --headless -u 10 -r 2 -t 1m
```
Local numbers are **not representative**: `runserver` is a single process, and the cache may be in memory (not Redis).
Use them only to check that the scenario works.

## Local 2-worker distributed smoke test (10 users, 1 minute)
Proves the distributed setup works end to end on one machine. **This is a local smoke test, not a performance result**
(see "Recorded smoke-test result" below). Use four PowerShell windows, all starting in `backend/`.

**Prerequisites:** `LOADTEST_DATABASE_URL` set in `.env` (direct PostgreSQL URL to `jaago_loadtest`); the database
migrated and seeded (`seed_loadtest_members`, then `seed_loadtest_activity --users 10`); Locust installed in `.venv`.
Environment variables used below (none is a secret): `LOADTEST_BASE_URL`, `LOADTEST_WORKERS` (must be `2` on the master and
on **both** workers), and `DJANGO_SETTINGS_MODULE` (different per window). Never paste token or `.env` contents anywhere.

**Window 1: the server under test** (database = `jaago_loadtest` only):
```
$env:DJANGO_SETTINGS_MODULE = "config.settings_loadtest"
.\.venv\Scripts\python.exe manage.py runserver 127.0.0.1:8000 --noreload
```
Check it from another window: `Invoke-RestMethod http://127.0.0.1:8000/api/v1/health/` should answer `ok`.

**Window 2: mint fresh tokens, then start the master.** Mint under the **dev** settings (the `loadtest` alias used by the
setup commands only exists there; `settings_loadtest` removes it on purpose), and start the test within a few minutes,
because a token file older than 5 minutes is refused:
```
$env:DJANGO_SETTINGS_MODULE = "config.settings_dev"
.\.venv\Scripts\python.exe manage.py mint_loadtest_tokens --users 10 --dry-run
.\.venv\Scripts\python.exe manage.py mint_loadtest_tokens --users 10 --confirm-database jaago_loadtest --overwrite
Remove-Item Env:DJANGO_SETTINGS_MODULE

mkdir load_tests\results -Force | Out-Null
$env:LOADTEST_BASE_URL = "http://127.0.0.1:8000"
$env:LOADTEST_WORKERS = "2"
.\.venv\Scripts\locust.exe -f load_tests\locustfile.py --master --master-bind-host 127.0.0.1 --master-bind-port 5560 `
    --headless --expect-workers 2 -u 10 -r 2 -t 1m --reset-stats `
    --csv load_tests/results/smoke-2workers --html load_tests/results/smoke-2workers.html
```
`--expect-workers 2` makes the master wait until exactly 2 workers are connected before it spawns any user. It prints
`Waiting for workers to be ready, 1 of 2 connected` until the second one arrives.

**Windows 3 and 4: the two workers** (one command in each; they may connect in any order, a few seconds apart):
```
$env:LOADTEST_BASE_URL = "http://127.0.0.1:8000"
$env:LOADTEST_WORKERS = "2"
.\.venv\Scripts\locust.exe -f load_tests\locustfile.py --worker --master-host 127.0.0.1 --master-port 5560
```
Each worker logs `this process has 5 of 10 minted accounts`: the master hands out worker index 0 and 1, and every
worker uses only its own block of the token file, so the 10 accounts are never shared. The run ends by itself after about
a minute (plus a few seconds to start); then all three processes exit. Exit status 0 means no failures and read p95 within 300 ms.

**Reading the reports** (`load_tests/results/`, git-ignored; none contains a token):
- `smoke-2workers.html`: open in a browser. Charts of users, requests per second and response times, plus the request
  and failure tables.
- `smoke-2workers_stats.csv`: one row per endpoint with `Request Count`, `Failure Count`, `Median Response Time`, the
  percentile columns (`95%` is the p95, in ms) and `Aggregated` as the last row.
- `smoke-2workers_failures.csv` and `_exceptions.csv`: both must have no data rows. A `429 throttled` message means a rate
  limit was hit; `401 unauthorised` means a token expired; `unexpected status 5xx` means a server error (check window 1).
- `smoke-2workers_stats_history.csv`: the same figures over time (`User Count` shows the ramp, 0 to 10).
- Because of `--reset-stats` the ramp-up requests are not in these files, so some of the 10 `auth/me [identity check]`
  requests (made at each user's start) are missing from them; that is expected. The identity check is excluded from the
  p95 judgement.

### Recorded smoke-test result (local only)
Local run on 22 Nov 2026: Django `runserver` on `127.0.0.1:8000` with `config.settings_loadtest`, PostgreSQL database
`jaago_loadtest` (100,000 seeded members, 10 minted accounts), 2 workers, 10 users, 1 minute, `--reset-stats`:

| Workers | Users | Requests recorded | Failures | Aggregate p95 | Exit status |
|---|---|---|---|---|---|
| 2 | 10 | 94 | 0 | 47 ms | 0 |

**This is a local smoke test, NOT a staging or production performance result.** It used a single-process development
server, a tiny request count and a local database. It shows only that the scenario, the identity check, the token slices
and the distributed start-up work. It says nothing about capacity or about the plan's 300 ms target at 3,000 users.

### Troubleshooting
| Symptom | Cause and fix |
|---|---|
| `ABORTING THE WHOLE RUN: The token file is N minutes old` (the run stops before any user starts) | The token file is older than 5 minutes (`LOADTEST_MAX_TOKEN_AGE_SECONDS`). Mint again (window 2, dev settings) and start straight away. A `401` on the identity check also means expired tokens, a different `SECRET_KEY`, or a server that is not using `jaago_loadtest`; do not continue until that is fixed. |
| Master stays at `Waiting for workers to be ready, 1 of 2 connected` | A worker is missing or cannot reach the master. Start the missing worker with the **same** `--master-port` as the master's `--master-bind-port` (5560). The master waits indefinitely by design; Ctrl+C stops it. |
| `Distributed run: set LOADTEST_WORKERS ...` or `This worker (index N) has no accounts` | `LOADTEST_WORKERS` is missing or different from the real worker count, or a worker was restarted (a restarted worker gets a new, higher index and has no accounts). Set it to `2` in every window and restart master and both workers together. |
| Port already in use / workers never connect | Another process holds the port. Find it with `Get-NetTCPConnection -State Listen -LocalPort 5560` and `Get-Process -Id <pid>`; stop your own leftover `locust` processes, or pick a free port and use it on the master (`--master-bind-port`) **and** both workers (`--master-port`). The web UI default 8089 is not used with `--headless`. |
| `Load test refused to start: Host ... is not local` | `LOADTEST_BASE_URL` points at a non-local host. For this local test it must be `http://127.0.0.1:8000`. |
| Every user stops with `More virtual users than accounts` | `-u` is larger than the minted accounts per worker (here 5 each). Mint at least as many accounts as users. |

## Full-load run against staging (30 minutes at 2x peak)
Needs the real stack: PostgreSQL (direct, named with "loadtest"), PgBouncer, Redis (for the throttle counters) and at
least two app instances, all with their own `SECRET_KEY`. Mint the tokens with that same key and database.

```
mkdir load_tests\results
$env:LOADTEST_BASE_URL = "https://staging.example.org"
$env:LOADTEST_ALLOWED_HOSTS = "staging.example.org"
$env:LOADTEST_ORIGIN = "https://<an origin listed in the staging CSRF_TRUSTED_ORIGINS>"
locust -f load_tests/locustfile.py --headless -u 3000 -r 50 -t 31m --reset-stats `
       --csv load_tests/results/staging-2x --html load_tests/results/staging-2x.html
```

- `-u 3000` is 2x the plan's 1,500 at once. A first run at `-u 1500` is the plan's peak.
- `-r 50` ramps up in about a minute. `--reset-stats` discards the ramp-up numbers when spawning finishes, and `-t 31m`
  adds that minute, so the figures judge about **30 minutes of steady full load**. Never judge ramp-up.
- Evidence: `--csv` writes `staging-2x_stats.csv`, `_stats_history.csv` (add `--csv-full-history` for every
  percentile), `_failures.csv` and `_exceptions.csv`; `--html` writes one readable report. `load_tests/results/` is git-ignored
  by default (it names the staging host); keep the files with the release notes. None of them contains a token.
- All simulated users share one IP, so per-IP limits apply (`auth_session` 600/min). For a **capacity** run set higher
  `THROTTLE_*` values on staging; do a second run with the real limits to see 429s where intended. With one load-generator
  IP the real-limit run is expected to throttle, which measures the generator more than the server.

### Distributed mode (needed at this size: one Python process will not generate 3,000 users comfortably)
Start one master and several workers (on Windows each worker is its own terminal; `--processes` is not available).
**Every worker, and the master, must have `LOADTEST_WORKERS` set to the number of workers.**

```
$env:LOADTEST_WORKERS = "4"
# master
locust -f load_tests/locustfile.py --master --headless --expect-workers 4 -u 3000 -r 50 -t 31m --reset-stats `
       --csv load_tests/results/staging-2x --html load_tests/results/staging-2x.html
# each of the 4 workers (same token file, same LOADTEST_WORKERS)
locust -f load_tests/locustfile.py --worker --master-host 127.0.0.1
```

- The master gives each worker an index (`WorkerRunner.worker_index`, set when the master acknowledges it). A worker uses
  only block `index` of the token file, so workers never share an account. 3,000 accounts and 4 workers give 750 each.
- A worker refuses to run (and the run aborts) if `LOADTEST_WORKERS` is missing, the master gives no index, or its
  index is too high. A worker that is **restarted** gets a new, higher index and has no accounts: restart the whole run.
- Copy the token file to every worker machine (it holds credentials: protect it like a password).
- Keep each worker under about 70% CPU; a saturated generator inflates the latencies you measure.

## Token refresh in a long run
A user refreshes at a random time between 40% and 100% of `LOADTEST_REFRESH_AFTER_SECONDS` (default 720 s) after the
start, never later than 60 s before its token expires, and then every 85-100% of the interval, so 3,000 users do not
refresh in the same minute. The CSRF token is fetched once per user and reused. A refresh is "permanent" failure when the
server answers 401, or 403 even with a fresh CSRF pair; after `LOADTEST_MAX_REFRESH_FAILURES` (default 3) such failures in a
row the user stops. Throttled or failing server answers are retried after 30 s and do not count.

## Reading the result
The run exits non-zero if any request fails (a 429 shows as `429 throttled`) or any read endpoint's p95 is over
`LOADTEST_READ_P95_MS` (default 300, the plan's figure). `auth/me [identity check]` is excluded from the latency check.
`members/<id>/profile/ (other member, expect 403)` counts as a success when it answers 403; a 200 there is an access-control
failure and is reported.

## Optional environment variables
`LOADTEST_TOKEN_FILE`, `LOADTEST_ORIGIN` (default `http://localhost:5173`), `LOADTEST_WAIT_MIN` / `LOADTEST_WAIT_MAX`
(seconds between requests, default 3 and 10), `LOADTEST_REFRESH_AFTER_SECONDS` (default 720),
`LOADTEST_ACCESS_LIFETIME_SECONDS` (default 900, the server's access-token lifetime), `LOADTEST_MAX_TOKEN_AGE_SECONDS`
(default 300), `LOADTEST_WORKERS`, `LOADTEST_MAX_REFRESH_FAILURES`, `LOADTEST_READ_P95_MS`, `LOADTEST_CSRF_COOKIE`,
`LOADTEST_REFRESH_COOKIE`.
