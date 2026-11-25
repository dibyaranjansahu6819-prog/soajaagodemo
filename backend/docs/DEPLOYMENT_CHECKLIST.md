# Deployment checklist (work plan v3, Task 1.12 "deploy checklist")

Tick each box on the day. **PENDING-HOSTING** marks anything that depends on the hosting provider or domain names, which the plan
lists as still to be decided (section 10); no values are invented here. Section references are to the work plan.

## 1. Before the release
- [ ] All tests pass: `python manage.py test` (the whole suite), `manage.py check`, `manage.py makemigrations --check --dry-run`.
- [ ] `python manage.py check --deploy` is **clean with the real production environment** (acceptance of Task 1.12). A run with dummy
      values has passed locally; the real run is **PENDING-HOSTING**.
- [ ] `pip-audit` is clean (section 5: "run pip-audit ... before release"). Last run 22 Nov 2026: **no known vulnerabilities in the 48 packages of
      `requirements.lock`** (PyPI advisory database; the OSV service was unreachable). **Rerun on release day**, and whenever a dependency changes:
      `pip-audit -r requirements.lock --no-deps --disable-pip --require-hashes`. Install pip-audit in a separate tools environment, not in the application.
- [ ] The Dockerfile installs from the lockfile (`pip install --require-hashes -r requirements.lock`) after upgrading the build's pip to 26.2 or newer
      (advisories in 25.3, see `docs/TASK_1_12_STATUS.md` section 2.4). **The image has not been built yet** (no Docker on the machine used so far): build it,
      then check `python --version` (3.12), `pip --version` (26.2+), `pip check` and `python manage.py check` inside it, and record the result in section 2.6 of the status document.
- [ ] Persons 2 and 3: the teammate confirmations listed in `docs/TASK_1_12_STATUS.md` section 3.5 (pledge CAPTCHA and the member-only pledge decision
      against the PDF, scan and Voices throttles, attendance fields, cap and pagination, audit-row tests, Redis cache). Their reports are **not source-verified**.
- [ ] No secrets in git; `.env` is untracked; token and dump files are git- and docker-ignored.
- [ ] Every Person 2 and Person 3 view has an explicit permission class and is covered by an allow and a deny test (section 5, Authorization).

## 2. Environment variables (section 5: secrets only in the environment)
- [ ] `DJANGO_SETTINGS_MODULE=config.settings_prod` on web **and** Celery worker (a missing value would fall back to development settings).
- [ ] `SECRET_KEY` (50+ random characters), `ALLOWED_HOSTS` (exact host names), `DATABASE_URL`, `DATABASE_DIRECT_URL`, `DB_USE_PGBOUNCER=true`.
- [ ] `QR_SECRET_KEY` (Person 3's attendance codes): its own 32+ random characters, not the `SECRET_KEY`. Changing it invalidates every member's code.
- [ ] `REDIS_URL` (the cache **and** the throttle counters; limits are shared across all servers) and `CELERY_BROKER_URL`.
- [ ] `CORS_ALLOWED_ORIGINS` and `CSRF_TRUSTED_ORIGINS`: https only, no wildcards. Member site and admin portal origins: **PENDING-HOSTING**.
- [ ] `GOOGLE_CLIENT_ID`, `CAPTCHA_PROVIDER` and its secret; `CAPTCHA_DEV_BYPASS` off.
- [ ] `ACCESS_TOKEN_MINUTES=15`, `ADMIN_LOGIN_MAX_FAILURES=5`; refresh cookie Secure.
- [ ] `AWS_STORAGE_BUCKET_NAME`, `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY` (+ `AWS_S3_ENDPOINT_URL`, `AWS_S3_CUSTOM_DOMAIN` for R2 / CDN).
- [ ] `SENTRY_DSN` set (an empty value only produces a warning, but the plan lists Sentry for errors). `config/sentry.py` already keeps request bodies,
      local variables, cookies and the credential / private-data field names out of events; do not loosen it.
- [ ] `NUM_PROXIES` = the number of proxies that append to `X-Forwarded-For`, and `BEHIND_PROXY=true` when TLS ends at a proxy. The plan does not require a
      proxy; set these only to match the real hosting. **PENDING-HOSTING.**
- [ ] `LOADTEST_DATABASE_URL` is **not** set (production refuses to start with it).

## 3. Platform (section 4)
- [ ] PostgreSQL with PgBouncer (transaction pooling); the database is not reachable from the internet. **PENDING-HOSTING.**
- [ ] Redis reachable from every app server, with high availability: a Redis outage makes the API answer 503 (fail closed, `Retry-After: 5`) until it returns,
      because throttling cannot count without it. **PENDING-HOSTING.**
- [ ] Object storage (S3 or Cloudflare R2) behind the CDN; uploads never touch the app server disk. **PENDING-HOSTING.**
- [ ] At least **2** gunicorn app instances, stateless, so one can restart without downtime (`gunicorn.conf.py`, `docker-compose.yml` runs one locally). **PENDING-HOSTING.**
- [ ] A Celery worker is running (certificates, emails, moderation, leaderboard refresh when those jobs exist).
- [ ] HTTPS only with HSTS (set by `settings_prod`); TLS certificates. **PENDING-HOSTING.**
- [ ] The admin portal has its own subdomain (section 5). The backend separates admin tokens and cookies; enforcing the admin host is an open decision
      that needs the real admin subdomain. **PENDING-HOSTING / team decision.**
- [ ] CDN caching headers for the public pages (`Cache-Control: public, s-maxage=60`, Person 2).

## 4. Database release steps
- [ ] Take (and test) a backup first: `docs/BACKUP_RESTORE_RUNBOOK.md`.
- [ ] `python manage.py migrate --database=direct` (never through PgBouncer). Migrations follow "safe migrations": add columns nullable, backfill, then tighten; none during an event.
- [ ] `python manage.py makemigrations --check --dry-run` reports no changes.
- [ ] Create the main admin: `python manage.py createsuperuser`.
- [ ] Seed the founding trusted members through `POST admin/trust/founding/` (the list of JAAGO IDs is to be supplied by the main admin, section 10).

## 5. Verify after the release
- [ ] `GET /api/v1/health/` answers `ok` (checks the database and Redis) on every instance.
- [ ] Sign in as a member (Google + captcha) and as the main admin; refresh and logout work; the refresh cookie is HttpOnly + Secure.
- [ ] A member token is refused on admin endpoints and an admin token on member endpoints.
- [ ] Stopping Redis briefly on staging gives a clean `503` JSON error (not a 500), `health/` reports unavailable, and service resumes when Redis returns.
- [ ] Alert on the `auth.admin_locked` audit action (admin lockout is a plan requirement and can be triggered by anyone who knows an admin e-mail).
- [ ] Sentry receives a test error. Request and query timing logs are collected (the `jaago.timing` log lines, INFO in production, WARNING for requests over `REQUEST_SLOW_MS` and queries over `SLOW_QUERY_MS`; plus the gunicorn access log); an alert on rising errors or latency exists (section 4, Visibility). **PENDING-HOSTING.**

## 6. Proof (section 4 "Proof", Task 1.12)
- [ ] Staging copy with **100,000 seeded members**, the real stack, 2 or more app instances.
- [ ] Locust test at **2x peak = 3,000 concurrent users** (the plan's peak is 1,500 at once) for 30 minutes at steady load, see `load_tests/README.md`.
- [ ] Reads **under 300 ms (95th percentile)**, **no errors**. The plan sets no requests-per-second target. (The scan target of 200 ms belongs to Person 3's scan endpoint.)
- [ ] Both a capacity run (raised throttles) and a run with the real throttle limits.
- [ ] Results kept (HTML and CSV reports).

## 7. Backups (section 4)
- [ ] Daily backups and point-in-time recovery enabled. **PENDING-HOSTING.**
- [ ] A restore from a real backup rehearsed on the hosting, and a point-in-time restore. **PENDING-HOSTING.**
- [ ] Object-storage protection for uploaded files (recommended).
