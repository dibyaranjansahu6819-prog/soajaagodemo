# Task 1.12 status: hardening, load test and release (work plan v3)

Updated 22 Nov 2026. Task 1.12 (Person 1) reads: *"Throttle classes, production settings, review of every app against section 5,
Locust or k6 test at 2x peak with 100,000 seeded members, backup and restore test, deploy checklist."* Acceptance:
*"check --deploy is clean and the load test passes."*

**How to read the labels**
- **Done**: completed in Person 1's code or documents.
- **Verified locally**: checked on this machine; the real environment is still needed.
- **Teammate-reported**: told to the project owner by the Person 2 / Person 3 teammates. **The source code of Persons 2 and 3 is not in this
  working copy, so none of it is source-verified and no code audit of their apps has been done.**
- **Hosting-dependent**: needs the hosting provider, which is deliberately not chosen yet. No hosting values are invented anywhere.

## 0.0 Update: Persons 2 and 3 are now in this tree (22 Nov 2026, after the merge)

Everything below that says "teammate-reported" or "source of Persons 2 and 3 is not in this working copy" was true when it was written. Their code is now
merged here and the whole project runs together: **1,697 tests OK, 6 skipped** (four PostgreSQL-only concurrency tests of Person 2, and Person 1's two),
`manage.py check` clean, `makemigrations --check` no changes, `check --deploy` clean under `config.settings_prod`. What the merged source and tests now show:

| Question from Task 1.12 | Verified in the merged code |
|---|---|
| Every view has an explicit permission class and an allow and a deny test | `apps/test_route_audit.py` walks all 202 routes: none falls back to `DenyAll`; exactly 34 routes are open to the public and the list is fixed in the test (reads, the sign-in endpoints, `health/`, and the writes `public/track/`, `community/posts/<id>/view/` plus the two Voices dispatchers whose POST needs a member). Person 2's admin API has a sweep that refuses every other role and anonymous on every route and method, and Person 3's endpoints each have an allowed and a forbidden test; I did not re-count them endpoint by endpoint. |
| Is `log_action()` used for every admin create, update and delete | Person 2: the content admin API writes its audit row inside the write transaction (`AdminBase`) and has an audit-row test per group; posters, learning content and certificates also call `log_action` and have audit-row tests, but I did not check each of those for the same-transaction rule. Person 3: `hooks.audit()` calls `log_action`, and since this merge every audited write calls it **inside** the transaction. `apps/community/test_audit_in_transaction.py` checks, for each admin write of Person 3 (scan, manual check-in, verify approve/reject, polls, updates, keep, remove and mute, unmute) and the Voices post and reply, that the real audit row appears and that a failing audit write rolls the change back. |
| Throttling | Person 3's scopes (`scan` 120/min, `qr` 30/min, `manual` 20/min, `member-write` 60/min) are now in `config/settings.py`. Person 3's admin writes use only the default `user` rate (240/min); they have no stricter write throttle and refused attempts are not throttled per IP (Person 2's admin API has both). |
| Private member data | The attendance desk sees a member's name, photo and JAAGO ID (scan, manual check-in, today's list); the events team has no member data; blood group and a voucher's mobile reach the main admin only. Open points: the today list shows members from every desk, and manual check-in answers "Member not found" versus success, which lets an attendance admin probe JAAGO IDs (20 a minute, 60 successes per event, every success audited). |
| CAPTCHA for public forms and pledges | Pledges are member-only: there is no public pledge write, so `verify_captcha` is not called by Persons 2 or 3. The only public writes are the page-view counters above (rate-limited, allow-listed, no personal data). A public pledge form would need the helper first. |

Person 3 changed three small things in Person 1's files, all tested: `MemberProfile.qr_epoch` and `blood_group` (migration `0009`), a revoked-member check inside
`trust.vouch`, and `QR_SECRET_KEY` (required by `settings_prod`, added to the production environment of `config/tests/test_settings_safeguards.py`).
`requirements.lock` was regenerated with the documented command and differs from before by `reportlab` only; `locust` was added to `requirements-dev.txt`
because `load_tests/` needs it.

## 0. Final submission review (22 Nov 2026)

**How it was done.** Task 1.12 and its neighbouring requirements were compared with the work plan v3 text (the Task 1.12 row, its acceptance column, section 4
"Built for 100,000 members" and section 5 "Security rules"), and with the code, tests, tooling and the three documents (`TASK_1_12_STATUS.md`,
`DEPLOYMENT_CHECKLIST.md`, `BACKUP_RESTORE_RUNBOOK.md`). The PDF could not be rendered by the PDF viewer available during this review (`pdftoppm` is missing);
the comparison uses the text extracted earlier from the same `BACKEND_WORK_PLAN.pdf` v3. No network, database change or Git operation was used in this review.
Latest checks: **803 tests OK, 2 skipped** (one PostgreSQL-only test on SQLite, one POSIX file-permission test on Windows), `manage.py check` clean,
`makemigrations --check --dry-run` no changes.
Query counts (plan section 4 "No slow queries"): `apps/accounts/tests/test_query_counts.py` and `apps/notifications/tests/test_query_counts.py` (16 tests, `assertNumQueries` on the real endpoints) pin the measured baseline of `auth/me` (4), `auth/refresh` (11 in tests: 7 real queries plus 4 savepoint statements), `member/profile` (GET 2, PATCH 3), `admin/members` (2, same for 1 row and a full page, search, filters and page 2) and the notification list (4), mark-read (5) and read-all (3); none grows with the amount of data (no N+1). Observation, not changed: `auth/me` also reads the Google identity and the admin profile for every caller (2 fixed extra queries).
Test isolation: the avatar test `test_uploading_an_avatar_does_not_break_the_search_name` (`apps/accounts/tests/test_members_directory.py`) now uses a temporary `MEDIA_ROOT`, so full test runs no longer add files to the real `media/` folder
(checked: the file count stayed at 21 across the module and full-suite runs). The 21 identical test avatars left by earlier runs are **still in `media/avatars/`**; they are referenced by no database row or code, and deleting them awaits the project owner's approval.

**Exact final status: the locally achievable parts of Task 1.12 are complete. Task 1.12 as a whole is NOT complete: both acceptance criteria
("`check --deploy` is clean" with the real environment, and "the load test passes" at 2x peak) depend on hosting and have not been met.** Nothing hosting-dependent is marked complete below.

### 0.1 Status table
| Requirement (plan reference) | Evidence completed | Status | Reason or dependency |
|---|---|---|---|
| **Throttle classes** (Task 1.12; section 5 "Abuse") | Person 1: per-scope classes in `apps/accounts/throttles.py` and `apps/notifications/throttles.py`, rates in `config/settings.py` (`auth_google` 40/min, `auth_session` 600/min, `auth_admin` 10/min, per-member scopes), tests; Redis outage now a clean 503 | **Partially complete** | Persons 2 and 3's throttles are teammate-reported only (section 3). Final rates are tuned after the staging load test. |
| **Production settings** (Task 1.12; section 5 "Platform") | `config/settings_prod.py` start-up guards (secret, hosts, PostgreSQL, Redis, https origins, captcha, cookies, token lifetime, lockout, no load-test database) with tests; Sentry options in `config/sentry.py` | **Partially complete** | Code complete. The real hostnames, origins, storage and secrets depend on hosting. |
| **Review of every app against section 5** (Task 1.12) | Person 1's apps audited and fixed (M2 Redis outage, M4 Sentry); Persons 2 and 3 checklist prepared (section 3) | **Partially complete** | Persons 2 and 3: **teammate-reported, not source-verified**; their source is not in this working copy. Person 1: M3 (admin-lockout policy) and M5 (admin host) open. |
| **Locust / k6 test at 2x peak with 100,000 seeded members** (Task 1.12; section 4 "Proof") | `load_tests/` (identity check, refresh, worker slices, p95 and failure rules); `jaago_loadtest` seeded with 100,000 members; local 10-user, 2-worker smoke test: 94 requests, 0 failures, aggregate p95 47 ms, exit 0 (**local smoke test, not a performance result**) | **Partially complete** | The 3,000-concurrent-user run needs the staging stack (hosting). |
| **The load test passes** (Task 1.12 acceptance) | None yet | **Pending** | Needs staging: reads under 300 ms (p95), no errors at 2x peak. No requests-per-second target exists in the plan and none is imposed. |
| **`check --deploy` is clean** (Task 1.12 acceptance) | Clean with dummy production values (also with a Sentry DSN set) | **Partially complete** | Must be rerun with the real production environment (hosting). |
| **Backup and restore test** (Task 1.12) | `scripts/pg_backup_restore.py` (21 tests): backup of `jaago_loadtest`, restore into a new `jaago_restore_test`, **26 of 26 comparisons passed**; runbook | **Partially complete** | Local rehearsal only. Repeat on the real hosting from a provider backup, and as a point-in-time restore. |
| **Backups every day plus point-in-time recovery** (section 4 "Database") | Runbook part B | **Pending** | Provider feature; hosting not selected. |
| **Database not reachable from the internet** (section 4 "Database") | `docker-compose.yml` publishes only the web port | **Pending** | Network configuration of the hosting. |
| **Deploy checklist** (Task 1.12) | `docs/DEPLOYMENT_CHECKLIST.md` | **Complete** | The checklist is done; the hosting items inside it are marked PENDING-HOSTING. |
| **`backend/README.md`** (plan Day 8 list) | `README.md` | **Complete** | |
| **Redis for the cache and throttle counters** (section 4) | `settings_prod` refuses to start without `REDIS_URL`; tests show the default cache is `RedisCache` and DRF throttling uses it | **Partially complete** | The Redis server and its availability come from hosting. |
| **At least 2 gunicorn instances** (section 4 "App servers") | `gunicorn.conf.py` | **Pending** | Hosting. |
| **Health endpoint, Sentry, request and query timing logs, alert** (section 4 "Visibility") | Health endpoint; Sentry configured (no bodies, no local variables, camelCase secrets scrubbed); gunicorn access log has request time; `config/middleware.py` logs request and query timing (path only, no bodies or SQL values; slow ones are WARNING; `config/tests/test_request_timing.py`, 8 tests) | **Partially complete** | The alert needs hosting; `SENTRY_DSN` is only a warning if empty. |
| **`pip-audit` before release** (section 5 "Platform") | `pip-audit 2.10.1`: no known vulnerabilities in the 48 locked production packages (PyPI advisories); 10 findings, all in development `pip` 25.3 | **Complete** (scope-limited) | PyPI advisory database; OSV was unreachable in the first run and, on a re-run, also reported nothing for the locked packages (section 2.4). Rerun on release day and when Persons 2 and 3 add packages. |
| **Lockfile and Docker image from the lockfile** (release) | `requirements.lock` (48 packages, 632 hashes) installs and passes `pip check`, checks and 728 tests on Python 3.14.2; `Dockerfile` installs it with `--require-hashes` after upgrading pip to 26.2+; 7 static Dockerfile tests | **Partially complete** | **The image has not been built (Docker unavailable): no Python 3.12 build or install is claimed.** |
| **Separate admin subdomain** (section 5 "Sessions") | Separate token realm, cookie name and path, tested | **Partially complete** | Nothing ties the admin endpoints to an admin host; needs the real admin origin (hosting). |
| **Public pledge with CAPTCHA** (section 2 roles table, section 5 "Abuse", Task 2.10) | The shared helper `apps.accounts.captcha.verify_captcha` exists (Person 1) | **Pending** | Teammate-reported: pledges are member-only. A team decision and the teammate's confirmation that submit calls the helper are needed. |

### 0.2 Persons 2 and 3 (teammate-reported, NOT independently source-verified)
Their source code is not in this working copy and no code audit of their apps was done. Reported to the project owner:
the complete endpoint list is in their `ARCHITECTURE.md` section 3 (its content was not provided here); Person 3's admin writes call `hooks.audit()` which calls `log_action()`,
every admin write is intended to be audited, and **only the attendance scan has an audit-row test**; Person 3's admin writes have only the general 300/minute user throttle,
Person 2 has 60 admin writes per minute and 30 refused attempts per IP; the attendance "today" endpoint returns checked-in members across all desks and manual check-in
distinguishes "Member not found" from success; the attendance team sees only name, photo and JAAGO ID, and the events team has no access to Person 3's member data;
pledges are authenticated-member-only and public view counters are rate-limited (not forms); the shared CAPTCHA helper is `apps.accounts.captcha.verify_captcha`; Redis must be configured in production for shared throttling.
Details and the exact confirmations needed: section 3.

### 0.3 Unresolved items
1. **Docker image build.** Docker is unavailable on this machine. Not built, nothing run inside an image, Python 3.12 install not verified. To do: `docker build`, then check `python --version` (3.12), `pip --version` (26.2+), `pip check`, `manage.py check`; record the result in section 2.6.
2. **3,000-user staging load test.** Needs the staging stack with 100,000 seeded members; 30 minutes at steady load; pass criteria: reads under 300 ms (p95) and no errors; also a run with the real throttle limits.
3. **Production backups and PITR.** Daily backups, point-in-time recovery, retention, who may restore, protection of uploaded files, and a restore rehearsal on the real hosting.
4. **Separate admin subdomain.** Unresolved until hosting selects the domain names; then add the admin-origin check (planned design in section 2.1, M5).
5. **Public pledge CAPTCHA.** Member-only pledges depart from the PDF's public pledge with captcha; decide, and confirm the submit endpoint calls `verify_captcha`.
6. **Remaining audit and permission evidence gaps (Persons 2 and 3).** Source review of every view's permission class and allow/deny tests; scan-specific and Voices throttles; attendance serializer fields, list cap and pagination; one audit-row test per admin write and the write and audit sharing a transaction; throttles using the Redis cache; poster upload checks and public-page cache headers; their endpoints are not in the load test.
7. **Smaller open items.** Admin-lockout policy (M3: alerting and a break-glass unlock); `NUM_PROXIES` to match the hosting (M1); low items L1-L8 were not re-verified; OSV was unreachable in the first audit run (a later re-run succeeded, section 2.4); Locust is installed in the development environment but listed in no requirements file; 21 leftover test avatars in `media/avatars/` await the owner's approval to be deleted.

### 0.4 Decisions needed from the team
- Choose the **hosting** (PostgreSQL with PgBouncer, Redis, object storage, domains including the admin subdomain): this unlocks the staging load test, `check --deploy` with real values, backups and PITR, two app instances and the admin-host check.
- **Pledge**: keep member-only (record the deviation from the PDF) or restore the public pledge with captcha.
- **Persons 2 and 3**: provide their source and written answers to section 3.5, and add one audit-row test per admin write.
- **Admin-lockout policy** and **backup policy** (retention, PITR window, who may restore).
- Who builds the Docker image and records the result (section 2.6).

## 1. Task 1.12 checklist (detail; section 0.1 is the final status)
| # | Requirement (plan reference) | Status | Evidence / what is left |
|---|---|---|---|
| 1 | **Throttle classes** (Task 1.12; section 5 "Abuse") | **Done** (Person 1's apps) | `apps/accounts/throttles.py`, `apps/notifications/throttles.py`, rates in `config/settings.py`. Persons 2 and 3: teammate-reported only (section 3). |
| 2 | **Production settings** (Task 1.12; section 5 "Platform") | **Done** (code); values **hosting-dependent** | `config/settings_prod.py` start-up guards, `config/tests/test_settings_safeguards.py`. |
| 3 | **`check --deploy` is clean** (acceptance) | **Verified locally** with dummy production values (no issues, 22 Nov 2026, also with a Sentry DSN set) | Rerun with the real environment: **hosting-dependent**. |
| 4 | **Review of every app against section 5** | Person 1: **Done**. Persons 2 and 3: **teammate-reported, not source-verified** | Sections 2 and 3. |
| 5 | **Locust test at 2x peak with 100,000 seeded members** (section 4 "Proof") | Tooling and 100,000-member seed **Done**; 3,000-user run **hosting-dependent (pending)** | `load_tests/`; section 5. |
| 6 | **Load test passes** (acceptance) | **Pending hosting** | Targets in section 5. |
| 7 | **Backup and restore test** (Task 1.12) | **Verified locally** (26 of 26 comparisons); production **hosting-dependent** | `scripts/pg_backup_restore.py`, `docs/BACKUP_RESTORE_RUNBOOK.md`. |
| 8 | **Daily backups plus point-in-time recovery; database not reachable from the internet** (section 4 "Database") | **Hosting-dependent (pending)** | Provider features. |
| 9 | **Deploy checklist**, **`backend/README.md`** (Task 1.12, Day 8) | **Done** | `docs/DEPLOYMENT_CHECKLIST.md`, `README.md`. |
| 10 | Redis for the cache and rate-limit counters (section 4 "Cache and throttling") | **Done** (code, tested) / **hosting-dependent** (the Redis server) | Section 2. |
| 11 | At least 2 gunicorn instances (section 4 "App servers") | **Hosting-dependent** | `gunicorn.conf.py` ready. |
| 12 | Health endpoint, Sentry, request and query timing logs, alerts (section 4 "Visibility") | Partly **Done** | Health endpoint and Sentry configuration done; gunicorn access log has request time; request and query timing log added (`config/middleware.py`); **alerts hosting-dependent**. |
| 13 | **`pip-audit` before release** (section 5 "Platform") | **Done** for the PyPI advisory database (22 Nov 2026): **no known vulnerabilities in the 48 locked production packages**; 10 findings in the development `pip` 25.3 (upgrade to 26.2+). OSV not reachable. | Section 2.4; `requirements.lock` created and verified (section 2.5). Rerun before the release and after any dependency change. |
| 14 | **Separate admin subdomain** (section 5 "Sessions") | **Unresolved until hosting is selected** | Section 2.3. |

## 2. Person 1 production readiness and the remaining security findings

### 2.1 The four findings from the earlier audit (source inspected 22 Nov 2026)
| Finding | What the code does | Action |
|---|---|---|
| **M2 Redis failure behaviour** | Throttling (`SimpleRateThrottle`) reads and writes the cache on every DRF request. With Redis unreachable (2 s timeouts, `config/settings.py`), the throttle's cache error was not handled, so (from reading the code; not run before the fix) the API would answer a generic 500; `health/` already answered 503. Failing closed (no request passes unthrottled) is correct for an auth API. | **Fixed** (`config/api/exceptions.py`): a Redis error now gives a clean `503 {"error": "The service is temporarily unavailable. Please try again shortly."}` with `Retry-After: 5`. Still fail-closed, logged at ERROR with the class name only (no Redis address or password), so Sentry still sees the outage. Tests: `config/tests/test_sentry_and_cache_outage.py`. A Redis outage still takes the API down: that needs Redis high availability from the hosting. |
| **M3 Admin-lockout denial of service** | `apps/accounts/admin_auth.py`: 5 consecutive wrong passwords lock the **account** for 15 minutes (counter and lock on the User row, shared by all servers); locked attempts are not counted again; the lock expires by itself; each attempt needs a captcha and is limited to 10/min per IP; every attempt and lock is audited. Someone who knows an admin's e-mail can lock that admin out repeatedly (15 minutes each time), including the main admin, whom nobody else can unlock early. | **Not changed.** The lock-after-5 behaviour is an explicit plan requirement (section 5 "Passwords and admin") and changing it would alter established authentication. **Team decision / recommendations:** alert on the `auth.admin_locked` audit action; consider a documented break-glass operator command to unlock an admin; keep the captcha and the per-IP throttle. |
| **M4 Sentry request-body / PII capture** | Sentry's scrubber matches only exact key names ("password", "token", ...). This API uses camelCase keys (`idToken`, `captchaToken`, `currentPassword`, `newPassword`, `regNo`, `mobile`), which it does **not** match, and local variables (such as `refresh` in `issue_tokens`) could also carry raw tokens. Confirmed by a test. | **Fixed** (`config/sentry.py`, used by `config/settings_prod.py`): request bodies are never attached, local variables are not attached, the scrubber is extended recursively with the project's credential and private-data names, `send_default_pii` stays off. Tests prove the stock scrubber misses the keys and the new one hides them, and that production applies the options. Trade-off: less debugging detail in Sentry events. |
| **M5 Admin host / subdomain separation** | The plan says the admin portal has its own subdomain, cookie and token audience (section 5 "Sessions"). Done: separate token realm, cookie name and cookie path, tested. **Not done: nothing ties the admin endpoints to an admin host or origin**; CORS and CSRF lists are global. | **Not changed; unresolved until hosting is selected.** It needs the real admin origin. Planned fix once known: an `ADMIN_ALLOWED_ORIGINS` list; admin endpoints refuse a request whose `Origin` is present and not in it; production requires it to be https and different from the member origins; tests. |
| M1 proxy count (optional) | `NUM_PROXIES` defaults to 0 and is not validated against the proxy setup. The plan does not require a proxy. | Document only; set it to match the real hosting (deployment checklist). |
| L1-L8 | Low-severity items from the earlier report. | Not re-verified in this pass. |

### 2.2 Production readiness (re-checked)
| Area | Result |
|---|---|
| **Redis-backed throttling** | Verified by tests: under `config.settings_prod` the default cache is `RedisCache` and DRF's throttle uses that cache; no Person 1 throttle swaps in its own cache; production refuses to start without `REDIS_URL`. The Redis server itself is hosting-dependent. Counters are shared across servers only if every instance uses the same Redis. |
| **Environment safeguards** | Start-up refuses: weak `SECRET_KEY`, wildcard hosts, SQLite, no Redis, eager Celery, non-https origins, missing Google or captcha configuration, captcha bypass, insecure refresh cookie, access token outside 5-30 minutes, lockout other than 5, any `LOADTEST_DATABASE_URL`. Development settings refuse real hostnames (so a worker without `DJANGO_SETTINGS_MODULE` cannot run with DEBUG on). Empty `SENTRY_DSN` only warns. |
| **Security settings** | DEBUG off, HTTPS redirect (health exempt), HSTS 1 year with subdomains and preload, Secure cookies, X-Frame DENY, nosniff, referrer policy. `check --deploy`: no issues with dummy values. |
| **Logging and error handling** | Console logging; no tokens, passwords or request bodies are logged (gunicorn access log has no headers or bodies); JSON 404 and 500 handlers with no details; DRF errors are `{"error": ...}`; Redis errors now a clean 503. Sentry: no PII, no bodies, no local variables. Request and query timing log: `config/middleware.py` (the `jaago.timing` logger, INFO in production; path only, never the query string, bodies, headers or SQL values). Missing: alerts (hosting-dependent). |
| **Migrations** | `makemigrations --check --dry-run`: no changes. The restored copy passes `migrate --check`. |
| **Unresolved production issues** | Redis outage still stops the API (hosting HA); admin subdomain enforcement (M5); admin-lockout DoS decision (M3); `NUM_PROXIES` to match hosting (M1). |

### 2.3 Admin subdomain requirement
Remains **unresolved until hosting is selected**: the plan requires an admin subdomain (section 5, and section 10 lists "the domain names (site and admin subdomain)" as an open input), and the backend can only enforce a host or origin once it is known.

### 2.4 Dependency audit (run 22 Nov 2026, with approval)
**Tool and commands.** `pip-audit 2.10.1`, installed in a separate temporary virtual environment (not in the project `.venv`, and not added to any requirements file the Docker image uses). Network use was limited to downloading the tools and packages and to pip-audit's vulnerability queries (package names and versions only; no project files, `.env` values or tokens). Service: PyPI's advisory database (PyPA advisory database), pip-audit's default.
1. `pip-audit --path <backend>/.venv/Lib/site-packages -f json --desc`: audits what is **actually installed** in the development environment.
2. `pip-audit -r requirements.lock --no-deps --disable-pip --require-hashes -f json --desc`: audits the **locked** production dependencies.

| Scope | Packages audited | Result |
|---|---|---|
| Installed `.venv` (Python 3.14.2) | 82 (none skipped) | **10 findings, all in one package: `pip` 25.3** (5 distinct advisories, each listed twice for two fix lines) |
| `requirements.lock` (production, 48 pinned packages) | 48 (none skipped) | **No known vulnerabilities found** |

**Findings in `pip` 25.3** (the installer in the development `.venv`; it is not an application dependency, is not in any requirements file, and is not part of `requirements.lock`). The service provides no severity rating; descriptions are summarised:

| Advisory (aliases) | Summary | Fixed in |
|---|---|---|
| PYSEC-2026-1796 (CVE-2026-1703, GHSA-6vgw-5pg2-w6jp) | a maliciously crafted wheel can extract files outside the install directory | 26.0 |
| PYSEC-2026-2875 (CVE-2026-3219, GHSA-58qw-9mgm-455v) | concatenated tar and ZIP files are treated as ZIP | 26.1 |
| PYSEC-2026-2876 (CVE-2026-6357, GHSA-jp4c-xjxw-mgf9) | self-update check after installing wheels imports from a risky location | 26.1 |
| PYSEC-2026-196 (CVE-2026-8643, GHSA-wf93-45jw-7689) | console/gui script names treated as paths without sanitising | 26.1.2 |
| PYSEC-2026-3721 (CVE-2026-13346, GHSA-qwm4-qh6w-59xr) | doubly-encoded package URLs from an index can install files to arbitrary locations | 26.2 / 26.2.0 |

**Remediation (not applied; nothing was upgraded automatically):** upgrade `pip` to **26.2 or newer** in the development environment (`python -m pip install --upgrade pip`) and in the Docker build (the `python:3.12-slim` image ships its own pip; add the upgrade step before `pip install`, or install from the lockfile with a current pip). The temporary verification environments used pip 26.3. These are risks when installing untrusted packages, so they matter most for the build and developer machines, not the running API.

**Limits of this result.**
- It covers **known** advisories in PyPI's database for the pinned versions at the time of the run. It is not a guarantee that the project is secure, and it does not test the application code, configuration or Persons 2 and 3's dependencies (their apps may add packages not in `requirements.txt`).
- A second source, **OSV** (`pip-audit -s osv`), could **not** be queried in the first run (connection to `api.osv.dev` reset three times). **Re-run later on 22 Nov 2026 with `pip-audit 2.10.1`: OSV was reachable and reported no known vulnerabilities in the 48 locked packages** (`pip-audit -r requirements.lock --no-deps --disable-pip --require-hashes -s osv`). The PyPI-source re-run gave the same results as the table above (lock: 48 packages, none vulnerable; installed `.venv`: 82 packages, only `pip` 25.3, 10 findings = 5 advisories listed twice). The installed `.venv` was not queried against OSV. The `.venv` still has `pip` 25.3 (not upgraded, by instruction).
- Packages used only for tooling and tests that are not in the lock were not audited separately beyond the installed-environment scan (Locust and its dependencies are installed in the `.venv` but are listed in no requirements file).

### 2.5 Lockfile
- `requirements.lock` (new): **48 packages**, every direct and transitive dependency of `requirements.txt` pinned with exact versions and **632 SHA-256 hashes**. `requirements.txt` is unchanged and remains the human-edited source.
- Generated with `uv 0.13.9` (`uv pip compile requirements.txt --constraints <pip freeze of the tested .venv> --universal --python-version 3.12 --generate-hashes`). The constraint file made it use exactly the versions the test suite had passed with (772 tests at that time; the suite is 779 tests now, the difference being the 7 Dockerfile tests added afterwards), so **no version was changed**: all 48 locked versions equal the `.venv` versions. Universal resolution with a minimum of Python 3.12 covers the Docker image (3.12) and newer interpreters on Windows, Linux and macOS.
- **Installation:** `pip install --require-hashes -r requirements.lock` (in a fresh virtual environment).
- **Verified** in a separate temporary venv (Python 3.14.2, pip 26.3, the `.venv` untouched): the documented command installed all 48 packages; the installed set equals the lock exactly; `pip check`: no broken requirements; `manage.py check`: no issues; `makemigrations --check --dry-run`: no changes; `manage.py test apps config scripts`: **728 tests OK, 2 skipped** (the `load_tests` package needs Locust, which is not a production dependency, so it was not run there; it passes in the main `.venv`).
- **Python 3.12:** every locked package's declared `Requires-Python` allows 3.12 (checked from the installed metadata: none excluded), and the resolution was made for 3.12. **Not run on Python 3.12 itself**: no 3.12 interpreter is installed here. A Docker build from the lockfile is the real proof and is left to the first image build.

### 2.6 Docker image (22 Nov 2026)
**Changed:** the `Dockerfile` now copies `requirements.lock` and runs `python -m pip install --upgrade "pip>=26.2" && pip install --require-hashes -r requirements.lock`
(pip is upgraded in the build environment only and is in no requirements file). Kept as they were: the `python:3.12-slim` base image, the non-root user (`--uid 10001`, `USER app`),
the environment settings and the gunicorn command. `.env` is not copied (`.dockerignore` excludes `.env`, `.env.*`, `load_tests/`, `backups/`, dumps, SQLite files and media).
The explanatory comment at the top of `requirements.txt` was updated; no version range was touched.

**Build result: NOT BUILT. Docker is not available on this machine** (no `docker` command, no Docker Desktop installation and no WSL were found), so:
- the image was **not built**, nothing was run inside it, and **no Python 3.12 build or install is claimed**;
- what *was* verified: static tests of the Dockerfile and `.dockerignore` (`config/tests/test_dockerfile.py`: base image, lockfile install with `--require-hashes`, pip upgrade before the install, pip not in any requirements file, non-root user kept, no `.env` copy, lockfile fully hashed), and the lockfile itself installs cleanly with hashes and passes `pip check`, `manage.py check` and 728 tests on Python 3.14.2 with pip 26.3 (section 2.5).
- **Still to do on a machine with Docker:** `docker build -t soajaago-backend backend/`, then `docker run --rm soajaago-backend python --version`, `pip --version` (must be 26.2 or newer), `pip check`, and `python manage.py check` (needs the production environment variables, or `DJANGO_SETTINGS_MODULE=config.settings_dev`). Record the Python and pip versions here.

## 3. Persons 2 and 3: integration checklist (teammate-reported, NOT source-verified)

### 3.1 What the teammates reported
1. **Endpoints:** the complete endpoint list is in their `ARCHITECTURE.md` section 3. That document is not in this working copy and its content was not given to Person 1, so **no endpoint is recorded here from it**. Endpoint groups below are those the **plan** defines for them, not a confirmation that each exists.
2. **Audit (Person 3):** admin writes use `hooks.audit()`, which calls `log_action()`; every admin write is intended to be audited; **only the attendance scan currently has an audit-row test**.
3. **Throttling:** Person 3's admin writes have only the general 300/minute user throttle. Person 2 has 60 admin writes per minute and 30 refused attempts per IP.
4. **Attendance:** the attendance "today" endpoint returns checked-in members across **all desks**. Manual check-in distinguishes "Member not found" from success.
5. **Private data:** the attendance team sees only **name, photo and JAAGO ID** through attendance endpoints. The events team has no access to Person 3's member data.
6. **Pledges:** authenticated-member-only. Public view counters are rate-limited and are not public forms.
7. **CAPTCHA:** the shared helper is `apps.accounts.captcha.verify_captcha` (Person 1).
8. **Redis:** must be configured in production for shared throttling.

Not reported (so unknown): whether the pledge submit endpoint calls `verify_captcha`; whether a scan-specific throttle exists; whether the attendance list is capped and paginated; transaction handling of write plus audit; each view's allow/deny tests.

### 3.2 Endpoint groups and permission boundaries
**Defined by the plan (PDF), implemented status teammate-reported only:**
| Group | PDF-defined boundary |
|---|---|
| Person 2: public reads (events, missions, SOS, stats, gallery, videos, legends, pledges), admin CRUD, poster requests and approval, registrations, learning, certificates | Public pages are read-only and cached 60 s (section 4); the events team may only submit poster requests and see its own (section 2 roles table); main admin approves (Task 2.5) |
| Person 3: attendance scan, today's list, hours / donations / skill offers, verification queue, Voices (posts, replies, polls, reports, moderation), pledges and skill offers | Scan: attendance team and main admin only (Task 3.6); today's list: attendance team, other roles 403, capped and paginated (Task 3.7); Voices posting only for trusted members (section 2 roles table) |

**Reported boundaries:** attendance team sees only name / photo / JAAGO ID; events team has no access to Person 3's member data; pledges member-only; view counters public but rate-limited.

### 3.3 Requirements versus what was reported
| Topic | **PDF requirement** (reference) | Teammate-reported | Needs |
|---|---|---|---|
| **Pledge CAPTCHA** | "Captcha on login, onboarding, pledge and public forms" (section 5 "Abuse"); roles table: the **public visitor** may "Submit a pledge (with captcha)"; Task 2.10: "POST public/pledges/ with captcha and throttle" | Pledges are authenticated-member-only; helper exists | **Team decision.** Making pledges member-only departs from the PDF's public pledge. Confirm the pledge **submit** endpoint calls `verify_captcha`, and record the deviation (or restore the public endpoint). |
| **Throttling on scan, Voices, public forms** | "Throttling on auth, public forms, scan and Voices" (section 5) | General 300/min on Person 3 admin writes; Person 2 60/min plus 30 refused per IP | Confirm a **scan-specific** throttle and the Voices throttle exist. The PDF sets no admin-write number. |
| **Attendance data access** | Attendance team "only scan member QR codes and see today's check-ins" (roles table); registration number, mobile and emergency contact visible only to the owner and admins (section 5 "Privacy") | Name, photo, JAAGO ID only | Source review of the attendance serializers: no regNo, mobile, e-mail or emergency contact. |
| **Attendance list cap and pagination** | "Only today's check-ins, capped and paginated; other roles get 403" (Task 3.7) | Returns all desks | Confirm the cap (at most 100 rows) and pagination exist. A per-desk filter is not in the PDF. |
| **Manual check-in "Member not found"** | The scan checks "the member exists" (Task 3.6) | Distinguishes not found from success | The difference is PDF-consistent. **Recommendation:** make sure it is throttled and audited, so JAAGO IDs cannot be enumerated. |
| **Admin audit** | "Every admin action is recorded: who, what, when, from which IP" (section 5 "Audit"); "Every admin write calls log_action" | `hooks.audit()` to `log_action()`; only the scan has an audit-row test | **Missing tests:** one audit-row test per admin write (explicit requirement coverage). |
| **Audit and transaction** | Not specified; Person 1's `log_action` says to call it in the same transaction as the write (`apps/audit/services.py`); the project does not set `ATOMIC_REQUESTS` | Not reported | **Recommendation:** confirm each admin write and its audit row share one `transaction.atomic`, and that no secret is placed in `extra`. |
| **Redis throttling** | "Redis for the cache and for rate-limit counters, so limits are shared across all servers" (section 4) | Redis must be configured in production | Confirm their throttles use the default cache. Person 1's `settings_prod` already refuses to start without `REDIS_URL`. |
| **Default-deny and permission classes** | "Every view has an explicit permission class" (section 5 "Authorization") | Permissions listed in `ARCHITECTURE.md` section 3 | Source review of every view; one allow and one deny test each. |
| Scan timing and uniqueness | Scan under 200 ms; unique (member, event) in a transaction (section 4, Task 3.6) | Not reported | Person 3 to confirm; not in the current Locust test. |
| Poster upload checks, public-page cache headers | 5 MB, Pillow type check, random names (section 5); `Cache-Control: public, s-maxage=60` (section 4) | Not reported | Person 2 to confirm. |

### 3.4 Recommended improvements (not in the PDF)
Tighter write throttles on Person 3's admin endpoints than the general 300/min; throttling and auditing of the manual check-in; alerting on repeated "Member not found"; one audit-row test per admin write; hooks tests that fail when an admin write has no audit row.

### 3.5 Exact items needing teammate confirmation or source review
1. Pledge: `verify_captcha` on submit, and the member-only decision against the PDF's public pledge.
2. Scan throttle and Voices throttle.
3. Attendance serializers (fields), `attendance/today` cap and pagination, and 403 for other roles.
4. Audit-row tests for every admin write; audit and write in one transaction.
5. Throttles use the default (Redis) cache.
6. Explicit permission class and allow/deny test per view.
7. Their endpoint names for Person 1 to add to the Locust test.

## 4. Load test
Seed: `jaago_loadtest` holds **100,000 seeded members** (preserved).

Local result (**a local smoke test, not a staging or production performance result**), 22 Nov 2026: Django `runserver` with
`config.settings_loadtest`, 2 Locust workers, 10 users, 1 minute, `--reset-stats`:
**94 recorded requests, 0 failures, aggregate p95 47 ms, exit status 0** (details: `load_tests/README.md`).
It shows the tooling, the identity check, the per-worker account slices and the distributed start-up work. It says nothing about capacity.

**Pending (hosting-dependent):** 100,000 seeded members and **2x peak = 3,000 concurrent users** (the plan's peak is 1,500 at once) for a
30-minute steady run on the real stack (PostgreSQL, PgBouncer, Redis, 2 or more app instances). It is **not** run against the local server.

| Target (section 4) | Value |
|---|---|
| Reads | under **300 ms** (95th percentile) |
| Errors at twice the expected peak | none |
| Scan (Person 3) | under 200 ms (not in the current test) |
| Requests per second | **no target in the plan; none is imposed** |

Not covered by the test: the admin directory search at 100,000 rows (Task 1.8) and every endpoint of Persons 2 and 3.

## 5. Backup and restore
Local rehearsal **verified** (22 Nov 2026): backup of `jaago_loadtest` and restore into a new `jaago_restore_test`, 26 of 26 comparisons passed
(`docs/BACKUP_RESTORE_RUNBOOK.md`). **Production daily backups and point-in-time recovery: hosting-dependent, pending.**

## 6. Decisions and inputs still needed before submission
- **Hosting** (PostgreSQL, Redis, object storage, domains including the admin subdomain): unlocks items 3, 5, 6, 8, 11, 12 and 14.
- **Pledge decision** (member-only versus the PDF's public pledge with captcha) and the teammate confirmations in section 3.5.
- **Admin-lockout policy** (M3): alerting and a break-glass unlock.
- **Backup policy:** retention, PITR window, who may restore.
- **Dependencies:** build the Docker image on a machine with Docker and record the Python and pip versions (section 2.6); upgrade `pip` to 26.2+ in developer environments; rerun `pip-audit` before the release (and when Persons 2 and 3 add packages).
