# SOA JAAGO backend

Django 5.2 + Django REST framework API for the SOA JAAGO platform, built to
`BACKEND_WORK_PLAN.pdf` v3. Everything is under `/api/v1/`, JSON is camelCase, errors look like `{"error": "message"}`.

| Area | Owner | Where |
|---|---|---|
| Platform, settings, accounts, trust, notifications, audit | Person 1 | `config/`, `apps/accounts/`, `apps/notifications/`, `apps/audit/` |
| Content, posters, registrations, learning | Person 2 | `apps/content/`, `posters/`, `registrations/`, `learning/` |
| Attendance, impact, community (Voices) | Person 3 | `apps/attendance/`, `impact/`, `community/` |

> **Merged working copy.** Person 2's and Person 3's apps are now in this tree (this README was written when they were empty stubs).
> Their endpoints are listed in the repo-root `ARCHITECTURE.md` section 3; the rules the merged code follows are in `CLAUDE.md` and `RULES.md`.
> Two things differ from what this README says elsewhere: Person 2's and Person 3's views send plain camelCase JSON (`config/api/plain.py`) instead of
> the default snake/camel conversion, and Person 3 added `QR_SECRET_KEY` (required in production), two `MemberProfile` fields and a revoked-member check in `vouch`.

More documents: [`docs/DEPLOYMENT_CHECKLIST.md`](docs/DEPLOYMENT_CHECKLIST.md),
[`docs/BACKUP_RESTORE_RUNBOOK.md`](docs/BACKUP_RESTORE_RUNBOOK.md), [`docs/TASK_1_12_STATUS.md`](docs/TASK_1_12_STATUS.md),
[`load_tests/README.md`](load_tests/README.md).

## Quick start (local)
Python 3.12+ (developed on 3.14). From `backend/`:

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements-dev.txt
copy .env.example .env          # then fill in .env (see below); never commit it
.\.venv\Scripts\python.exe manage.py migrate
.\.venv\Scripts\python.exe manage.py createsuperuser      # the main admin (email + password)
.\.venv\Scripts\python.exe manage.py runserver
```
`manage.py` uses `config.settings_dev` (DEBUG on, SQLite, in-memory cache, no Redis needed). Servers and Celery workers must
set `DJANGO_SETTINGS_MODULE=config.settings_prod`; the development settings refuse to start when `ALLOWED_HOSTS`,
`CORS_ALLOWED_ORIGINS` or `CSRF_TRUSTED_ORIGINS` name a real (non-local) host.

Docker: the image (`Dockerfile`, Python 3.12) installs `requirements.lock` with `pip install --require-hashes` after upgrading pip to 26.2 or newer, and never
copies `.env`. It has **not been built yet** (no Docker was available when this was written; see `docs/TASK_1_12_STATUS.md` section 2.6).
`docker compose up --build` starts gunicorn behind PgBouncer + PostgreSQL + Redis + a Celery worker, using
`config.settings_dev` unless `.env` says otherwise (see `docker-compose.yml`).

## Dependencies
`requirements.txt` holds the human-edited version ranges; `requirements-dev.txt` adds the test and audit tools. **`requirements.lock`** pins all 48
production packages (direct and transitive) to exact versions with SHA-256 hashes, resolved for Python 3.12 and newer. Install a reproducible environment with:

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install --upgrade pip          # 26.2 or newer (older pip versions have known advisories)
.\.venv\Scripts\python.exe -m pip install --require-hashes -r requirements.lock
```
Do not edit the lockfile by hand. To change a dependency: edit `requirements.txt`, regenerate the lock (command in the lockfile header, needs `uv`), review the diff,
rerun the tests and `pip-audit`. Audit (22 Nov 2026, PyPI advisory database): no known vulnerabilities in the locked production packages; details and limits
in `docs/TASK_1_12_STATUS.md` section 2.4. The tests need `cryptography`, which is part of the lock; the load test also needs Locust, which is not a production dependency.

## Settings modules
| Module | Use |
|---|---|
| `config.settings_dev` | Laptop and docker compose. DEBUG on. |
| `config.settings_prod` | Servers. Refuses to start on an unsafe configuration (details below). |
| `config.settings_loadtest` | The server under a local load test; its only database is `LOADTEST_DATABASE_URL`. |

`config.settings_prod` refuses to start unless: `SECRET_KEY` is real (50+ characters, not a placeholder); `ALLOWED_HOSTS` has no
`*`; the database is PostgreSQL; `REDIS_URL` is set (shared cache and throttle counters); Celery is not in eager mode; all CORS and
CSRF origins are `https://`; `GOOGLE_CLIENT_ID` and the CAPTCHA secret are set; `CAPTCHA_DEV_BYPASS` is off; the refresh cookie is
Secure; `ACCESS_TOKEN_MINUTES` is 5-30 (plan: about 15); `ADMIN_LOGIN_MAX_FAILURES` is 5; no `LOADTEST_DATABASE_URL`. An empty
`SENTRY_DSN` only logs a warning (when set, Sentry gets no request bodies, local variables or credential fields: `config/sentry.py`). The storage
backend must be S3-compatible (`AWS_*` variables). If Redis is unreachable the API answers a clean `503` (fail closed) instead of a 500.

## Environment variables
Names only; `.env.example` is the full, commented list. Real values live in `.env` or the host's environment, never in git.

| Group | Variables |
|---|---|
| Core | `DJANGO_SETTINGS_MODULE`, `SECRET_KEY`, `ALLOWED_HOSTS` |
| Database | `DATABASE_URL`, `DB_USE_PGBOUNCER`, `DATABASE_DIRECT_URL` (migrations / backups, bypasses PgBouncer) |
| Cache, queue | `REDIS_URL` (required in production), `CELERY_BROKER_URL` |
| Browser access | `CORS_ALLOWED_ORIGINS`, `CSRF_TRUSTED_ORIGINS` (explicit lists, no wildcards) |
| Sign-in | `GOOGLE_CLIENT_ID`, `CAPTCHA_PROVIDER`, `TURNSTILE_SECRET` / `RECAPTCHA_SECRET`, `CAPTCHA_DEV_BYPASS` (dev only) |
| Tokens | `ACCESS_TOKEN_MINUTES`, `REFRESH_TOKEN_DAYS`, `REFRESH_COOKIE_*`, `ADMIN_REFRESH_COOKIE_*`, `ADMIN_LOGIN_MAX_FAILURES`, `ADMIN_LOCKOUT_MINUTES` |
| Client IP | `NUM_PROXIES` (how many trusted proxies sit in front; a wrong value lets clients spoof their IP), `BEHIND_PROXY` |
| Files | `MEDIA_ROOT` (dev), `AWS_STORAGE_BUCKET_NAME`, `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `AWS_S3_ENDPOINT_URL`, `AWS_S3_REGION_NAME`, `AWS_S3_CUSTOM_DOMAIN` |
| Monitoring | `SENTRY_DSN`, `SENTRY_ENVIRONMENT`, `SENTRY_TRACES_SAMPLE_RATE`, `REQUEST_TIMING_LOG_LEVEL` (INFO in production: one request and query timing line per request, path only), `REQUEST_SLOW_MS` (300), `SLOW_QUERY_MS` (100) |
| Rates | `THROTTLE_*` (per scope, e.g. `THROTTLE_AUTH_GOOGLE=40/min`), `DISCLAIMER_CURRENT_VERSION` |
| Load test | `LOADTEST_DATABASE_URL` (dev shells only; production refuses it) |

## Database and migrations
PostgreSQL in production (SQLite on a laptop only), pooled by PgBouncer in transaction mode (`DB_USE_PGBOUNCER=true`).

```powershell
.\.venv\Scripts\python.exe manage.py migrate                          # development
.\.venv\Scripts\python.exe manage.py migrate --database=direct        # servers: straight to PostgreSQL (DATABASE_DIRECT_URL)
.\.venv\Scripts\python.exe manage.py makemigrations --check --dry-run # must say "No changes detected"
```
Migrations of accounts (0001-0008) and notifications (0001) are checked in. Follow the plan's "safe migrations" rule: add columns
as nullable first, backfill, then tighten; no long table locks during an event.

## API overview (Person 1)
All routes are under `/api/v1/`. The default permission is **deny**: every view names its permission explicitly.

| Group | Endpoints |
|---|---|
| Health | `GET health/` (database + Redis check, public) |
| Member session | `POST auth/google/` (Google ID token + captcha), `GET auth/csrf/`, `POST auth/refresh/`, `POST auth/logout/`, `GET auth/me/` |
| Admin session | `POST auth/admin/login/` (captcha, lockout after 5 failures), `auth/admin/refresh/`, `auth/admin/logout/`, `auth/admin/change-password/` |
| Member | `POST member/onboarding/`, `GET/PATCH member/profile/`, `PUT/DELETE member/profile/avatar/`, `GET members/<id>/profile/` (owner or main admin), `POST member/vouch/`, `GET member/trust/`, `GET/POST member/disclaimer/`, `GET member/notifications/`, `POST member/notifications/<id>/read/`, `POST member/notifications/read-all/` |
| Main admin | `admin/local-admins/` (+ `<id>/`, `disable`, `enable`, `unlock`), `admin/members/` (+ `<id>/`, `disable`, `enable`, `<id>/trust-chain/`), `admin/trust/`, `POST admin/trust/founding/` |

Roles are `member`, `main_admin` and `local_admin` (team `attendance` or `events`); a leader is a member attribute. The refresh token
only ever travels in an HttpOnly, Secure cookie (separate cookie and path for the admin realm); access tokens last about 15 minutes.
Every admin action is recorded with `apps.audit.services.log_action` (call it inside the same transaction as the write). Other apps
use `apps.notifications.services.notify` and `apps.accounts.captcha.verify_captcha`.

## Testing
```powershell
.\.venv\Scripts\python.exe manage.py test                       # whole suite (803 tests on 22 Nov 2026, ~30 s; 2 skipped: one PostgreSQL-only test on SQLite, one POSIX file-permission test on Windows)
.\.venv\Scripts\python.exe manage.py test apps.accounts load_tests config scripts   # Person 1 + tooling
.\.venv\Scripts\python.exe manage.py check
.\.venv\Scripts\python.exe manage.py makemigrations --check --dry-run
```
Release checks (see the deployment checklist): `check --deploy` with the real production environment, and `pip-audit`.

## Load test, backup and restore
- Locust load test (100,000 seeded members, 2x peak): [`load_tests/README.md`](load_tests/README.md). The 3,000-user staging run is pending.
- Local backup / restore rehearsal: `python scripts/pg_backup_restore.py info | backup | restore | verify` (see the runbook).
- Production backups and point-in-time recovery come from the hosting provider and are **pending** the hosting decision.
