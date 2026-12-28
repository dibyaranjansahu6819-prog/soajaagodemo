# SOA JAAGO

A trilingual (EN / हिंदी / ଓଡ଼ିଆ) social-impact, volunteering and community platform for SOA students, faculty, NGOs and local volunteers. Two parts in one repo:

- `soa-jaago/` – React 19 + Vite + TypeScript frontend: member site, public pages, and a separate admin portal. **The member site and public pages are wired to the backend (see README 2026-11-23); the admin portal is wired too (see README 2026-11-23, second entry). Since 2026-11-28 admins have no password: they sign in with an e-mailed one-time password (README 2026-11-28).**
- `backend/` – Django 5.2 + Django REST Framework API under `/api/v1/`. **All three people's backends are merged here:** Person 1 (auth, profiles, trust records, disclaimer, audit, notifications, settings, Docker, load test), Person 2 (landing content, posters, registrations, learning, certificates) and Person 3 (ledger, attendance, Voices). Connected to the member site, public pages and the admin portal.

`README.md` is the frontend's architecture map and changelog (keep it current when changing frontend components). `docs/PRODUCT_SPEC.md` is the original spec. `ARCHITECTURE.md`, `PRD.md`, `RULES.md` describe the system, the product and the coding rules. `backend/README.md`, `backend/docs/` and `backend/load_tests/README.md` are Person 1's. Don't commit, push or open PRs unless asked.

## Commands

Frontend (run in `soa-jaago/`): `npm run dev` (site :5173) · `npm run dev:admin` (admin :5174) · `npm run build` / `build:admin` (runs `tsc -b`) · `npm run lint` (oxlint).

Backend (run in `backend/`, Python 3.12 venv at `.venv`, Windows paths):

```bash
./.venv/Scripts/python.exe manage.py test                              # whole project (~1,700 tests, ~40 s, 6 skipped)
./.venv/Scripts/python.exe manage.py test apps.community.test_voices   # one module
./.venv/Scripts/python.exe manage.py test apps.test_real_login         # real JWTs through Person 1 + 2 + 3 together
./.venv/Scripts/python.exe manage.py test apps.test_route_audit        # default-deny over every route
./.venv/Scripts/python.exe manage.py check
```

Fresh setup: `python -m venv .venv`, `.venv/Scripts/python.exe -m pip install -r requirements-dev.txt`, then **copy `.env.example` to `.env`** and give `SECRET_KEY` a value (`.env` is git-ignored). `manage.py` defaults to `config.settings_dev`; servers set `DJANGO_SETTINGS_MODULE=config.settings_prod`. Never commit `.venv/`, `db.sqlite3`, `.env`, `media/`, database dumps or load-test tokens.

The 6 skipped tests: Person 2's four concurrency tests need PostgreSQL; Person 1's two are a PostgreSQL-only test and a POSIX file-permission test. Run the first four against PostgreSQL before launch.

`requirements.txt` holds ranges; Docker installs the hash-pinned `requirements.lock`. After changing `requirements.txt`, regenerate the lock with the command in its header (it was extended with `reportlab` for Person 2's certificate PDFs).

Backups (outside the repo, not in git): `../backups/backend_person3_20261121-181701` is Person 3's backend before Person 2 was merged; `../backups/backend_merged_p2p3_20261122-202153` is Persons 2+3 merged, before Person 1 was merged.

## Product rules the code must keep

- **There is no JAAGO score and no points ledger.** Members have 8 semester badges (entry semester + 1 per 6 months, max 8), events attended against a goal of 2.5 per semester, and verified activities. The only points anywhere are the Learn & Act game board: 10 per game per day, four games.
- **The server decides everything that counts.** Clients can never write status, points, badges, role, team, verified_by, counters or `hidden`. Use explicit serializer fields; never `fields = '__all__'` on writable models.
- Attendance is by the member's **rotating 15-second code** (`apps/attendance/totp.py`), never a static QR. Typed IDs also need the code. A dead phone goes through the logged manual override.
- Voices posting needs: SOA student + disclaimer + registration no./phone/photo + trusted + (if vouched rather than added by the main admin) 2 QR-verified activities. Reading is public; reporting and voting are open to any signed-in member.
- Plain text only in user content (no HTML tags, no control characters). Private fields (registration no., mobile, e-mail, blood group) never appear in public or peer-facing responses; local admins see only what their work needs.
- **Every admin write is audited in the same transaction as the change** (`log_action`): if the audit row cannot be written, the change must not stay.

## Backend layout (`backend/apps/`)

| App | Owner | Owns |
|---|---|---|
| `accounts` | P1 | `User` (e-mail login; `role` member/main_admin/local_admin, `team` attendance/events), `MemberProfile`, Google login, JWT sessions, admin login + lockout + captcha, onboarding, avatars, local admins, members directory, **`TrustRecord` (vouch chain) and `DisclaimerAcceptance`**, permission classes, `testing.py` helpers (mine), `profiles.py` helpers (mine) |
| `audit`, `notifications` | P1 | `log_action()` (append-only `AuditLog`), `notify()` |
| `impact` | P3 | Activity ledger (`Contribution`), `record_activity()` (the **only** writer), badges/goal, member impact APIs, donations, game board, verification queue + donations inventory, pledges & skill offers, learning progress, `PillarTotal`, `catalog.py`, `hooks.py` |
| `attendance` | P3 | QR scan, manual override, today's list, `totp.py` (rotating code), `GET member/qr/` |
| `community` | P3 | Polls, Voices posts/replies/votes/saves/drafts, **Voices trust on top of P1's records** (pending rule, revocation, voucher flags), reports & moderation & mutes, official updates, people directory, pulse, admin member summaries |
| `content` | P2 | Landing content (events, missions, SOS, gallery, legends, videos, pledge cards, stats, campaigns, skill requests) + the newest-frontend extras (`extra_*.py`, `member_urls.py`): SOS respond + responder list, pledge likes, legends by year + annual reset, impact map, growth points (`manage.py snapshot_growth`), About/Why copy (`site_content.py`), mission briefs, dispatch, Live Wire, teaching log, page-view counter (`tracking.py` allow-list), admin analytics + activity feed |
| `posters`, `registrations`, `learning` | P2 | Poster requests + approval; event/mission/campaign registrations with waitlists; learning content and certificates (PDF by a Celery job). `learning` is *not* `impact/learning.py` (that is a member's own progress) |
| `config/` | P1 | `settings.py` (+ `settings_dev/prod/loadtest`), `urls.py`, `api/` (error handler, pagination, camelCase renderer/parser, `plain.py` is mine), middleware, health, Celery, Sentry |

Per feature the files follow one shape: `models.py` → rules in a service module (`services.py`, `trust.py`, `voices.py`, `moderation.py`, `pledges.py`, …) → thin `*_views.py` → `urls.py` (included from `config/urls.py`'s `API_V1` list). Put rules in the service, not the view.

### How the three connect

- Person 3 → Person 1: `apps/impact/hooks.py` is the single seam: `audit()` → `log_action`, `notify()` → `notify`. Voices reads trust and the disclaimer through `community/trust.py` (`TrustRecord`, `is_trusted()`, `disclaimer.current_acceptance()`); it never writes either table.
- Person 2 → Person 1/3: each app's `deps.py` (and `content/admin_deps.py`, `learning/cert_deps.py`) is the only place it imports their code. Certificates take the badge level from `impact/badges.py`.
- Person 3 → Person 2: `Contribution.event` points at `content.Event`; check-in needs a `LIVE` event; `impact/catalog.py` reads skill requests from `content.SkillRequest` (challenges are still hard-coded there).
- **What Person 3 added inside Person 1's code** (small, flagged, tested): `MemberProfile.qr_epoch` and `.blood_group` (+ migration `accounts.0009`); a hook in `accounts/trust.py::vouch` so a member whose Voices access was revoked cannot vouch; `settings.py` throttle scopes (`scan`, `qr`, `manual`, `member-write`), `QR_SECRET_KEY` and Person 2's cache middleware; a `QR_SECRET_KEY` guard in `settings_prod.py` (and the variable in `config/tests/test_settings_safeguards.py`'s production environment); `locust` in `requirements-dev.txt`.

## Conventions

- Errors are `{"error": "message"}` (handler `config/api/exceptions.py`; validation adds `fields`). Use 400/401/403/404/409/429 deliberately: 409 = already done/conflict, 429 = a limit, 503 = a dependency is down (the request is refused, never let through).
- **Two JSON conventions:** Person 1's views use the project default (responses camelized, bodies snake_cased by `config/api/renderers.py` / `parsers.py`). Person 2's and Person 3's views use plain JSON exactly as written (camelCase names in serializers and hand-built dicts): `from config.api.plain import PlainAPIView as APIView`, or explicit `parser_classes`/`renderer_classes`. A view that forgets this has its camelCase body rewritten to snake_case and silently fails validation.
- **Default-deny:** the project default permission is `DenyAll`. Every view sets its own class from `apps/accounts/permissions.py` (compose with `|`, e.g. `IsAttendanceAdmin | IsMainAdmin`). Member views that read `request.user.member_profile` use `IsMemberWithProfile` (`accounts/profiles.py`). `apps/test_route_audit.py` fails on any route that falls back to deny-all or on a newly open route that is not on its reviewed list. Public read views set `authentication_classes = []` and a `Cache-Control: public` header.
- Every list is paginated with a capped class. Never return an unbounded list.
- **Scale rule:** no endpoint may count or sum across all members per request. Keep running counters (`Post.score`, `PollOption.votes`, `WeeklyGamePoints`, `DailyUsage`, `Pledge.like_count`, `SOSAlert.responded_count`, `impact.PillarTotal`, `content.RouteView`) updated with `F()` in the same transaction; rank from indexed lookups. Use `select_related` and assert query counts. `PillarTotal` is bumped in the only two places a contribution becomes VERIFIED (`record_activity`, `verification.decide`) and skips rows with no pillar so check-ins stay cheap; `manage.py rebuild_pillar_totals` repairs drift. The landing growth chart is a monthly snapshot (`manage.py snapshot_growth`), which needs a scheduler (cron or Celery beat) at deployment.
- Races: rely on database unique/check constraints, conditional `UPDATE … WHERE`, and `transaction.atomic()` savepoints. Catch `IntegrityError` and turn it into 409.
- **Audit and notify:** call `audit(...)` INSIDE the `with transaction.atomic():` block of the write; it does not swallow errors (`apps/community/test_audit_in_transaction.py` sweeps this). `notify(member, title, body)` also writes in the caller's transaction and silently skips someone who cannot be notified (an admin, or a member not yet onboarded).
- Throttle rates live in `config/settings.py` (`REST_FRAMEWORK["DEFAULT_THROTTLE_RATES"]`, env-overridable).
- Hard-coded content that Person 2 will own (challenges) lives in `impact/catalog.py` behind four functions.

## Trust and the disclaimer (Person 1 owns the records)

`TrustRecord` and `DisclaimerAcceptance` are append-only and belong to Person 1 (`accounts/trust.py`, `disclaimer.py`); vouching, the founding seed and the disclaimer endpoints are theirs (`member/vouch/`, `admin/trust/founding/`, `member/trust/`, `member/disclaimer/`). Voices reads them. A main admin's choice is trusted at once; a vouched member is *pending* until 2 QR-verified activities (Person 3's rule, worked out live). Revocation is Person 3's, kept in `community.TrustRevocation` beside the records (revoked members cannot post, reply or vouch; it does not cascade). `vouch()` requires the voucher to pass `community.trust.is_trusted()` (founding, or 2 QR-verified activities), so a *pending* member cannot vouch for others — resolved; it used to only check that the voucher had any trust record at all.

## Migrations: current policy (temporary)

Person 1's, Person 2's, `audit`'s and `notifications`' migrations have their own history and are **never regenerated**; changes there are new migrations (`makemigrations <app>`). Nothing is committed or applied to a real database yet, so after a model change in **Person 3's `impact` or `community`** their initial migrations are deleted and regenerated (`attendance` has no models):

```bash
rm -f apps/impact/migrations/0001_initial.py apps/community/migrations/0001_initial.py
./.venv/Scripts/python.exe manage.py makemigrations impact community
```

**Stop doing this the moment migrations are committed or applied to a real database** — add new migrations instead.

## Testing conventions

- Subclass `ApiTestCase` (`apps/accounts/testing.py`): it clears the cache, because throttle counters are keyed by user id and would bleed between tests. Helpers: `make_member()` (a real profile through Person 1's `create_member_profile`, `member_type="student"` by default), `make_admin(role, team)`, `make_trusted(profile, vouched_by)`, `accept_disclaimer(profile)`, `make_event()` (Person 2's `Event` needs a date and start time), `make_role_user(name)`, `clear_audit()` (tests only: the log is append-only), `client_for(user)`.
- `client_for` uses `force_authenticate`, which skips the real JWT check and the token's user lookup (so its query counts are one lower than a real request). `apps/test_real_login.py` sends real `Bearer` tokens through the whole stack; add to it when a flow depends on authentication itself.
- Every endpoint gets an *allowed* test and a *forbidden* test (wrong role, other member's data, anonymous). Also test validation limits at the boundary, idempotency, and `assertNumQueries` on hot paths.
- After adding a safety rule, break it temporarily and confirm a test fails, then restore it. Most rules here were checked this way.
- A refused request must leave nothing behind (no row, no counter, no slot used) — assert it.
- Person 1's tests use real tokens (`apps/accounts/tests/helpers.py`); Person 2's admin tests use `AdminTestCase` (`content/tests/base.py`).

## Gotchas already hit

- `exclude()` through a multi-valued relation also drops rows with *no* related rows → use `exclude(pk__in=Subquery)`.
- A correlated `Exists(... OuterRef ...)` annotation used inside an aggregate's `filter=` returned wrong counts → use a join condition there.
- Python `\d`, `\w` and `str.isdigit()` accept other scripts' digits; `hmac.compare_digest` raises on non-ASCII. Use `re.ASCII` and `.isascii()` for IDs, codes and dates.
- DRF `BooleanField` accepts `"yes"`, `"1"`, `"on"`; Postgres sorts NULL first in `DESC` (wrap nullable aggregates in `Coalesce`).
- `assertNumQueries` counts savepoint statements; Person 1's `IsOnboardedMember` costs a second profile query per request (use `IsMemberWithProfile`).
- Person 1's `AuditLog` queryset refuses `delete()`/`update()`; `User` has no `username`, `get_full_name()` or superuser flag; the project has **no Django sessions and no Django admin site** (the admin portal is the React app).
- `MemberProfile.avatar` is a file: use `avatar_url(profile)` (`accounts/profiles.py`), never the field in JSON. `joined_at` is a date. Registration number and mobile are mandatory, so a saved profile can only lack its photo.
- Three reports auto-hold a post, and `member-write` is 60/min: in tests use a fresh post per report and don't loop past the throttle expecting the daily limit.
- HTML-tag check is `<[a-zA-Z/!?]` on purpose, so `a < b` is allowed.
- With the Bash tool, very long heredocs can fail; write large files with the Write tool. `python -I` ignores `PYTHONIOENCODING`: use `-X utf8`.

## Frontend notes

- Member site and public pages call the API through `src/lib/api.ts` (`NEXT_PUBLIC_API_URL`, see `soa-jaago/.env.local.example`); the access token lives in memory and the refresh cookie needs the CSRF token from `auth/csrf/`. The admin portal uses its own realm client, `src/admin/adminApi.ts` (own token and cookie). Admins sign in with an e-mailed one-time password (no fixed password, no demo accounts): set `MAIN_ADMIN_EMAIL` in `backend/.env`, leave `EMAIL_HOST` empty so the e-mail is printed in the backend's terminal, and use `CAPTCHA_DEV_BYPASS=true` locally if you do not want the real captcha. `manage.py issue_admin_code <email>` is the emergency way in. `vite.admin.config.ts` defines `process.env.NEXT_PUBLIC_*` because Vite has no `process`; restart `npm run dev:admin` after changing it.
- Still to do on the frontend: browsing campaigns (no member endpoint), per-event hero headlines, multi-language content, the admin screens for learning content (quiz, riddles, skill bites, manuals, paths), site copy (About / Why), the gallery, pledge cards, stats, skill requests, campaigns, certificates and the map / growth data, and a real admin login to replace the demo sign-in. `src/data/mockData.ts` is now only used for constants and types.
- Testing Voices locally: `DEV_AUTO_UNLOCK_VOICES=true` in `backend/.env` (DEBUG only, refused in production) gives each member who signs in the 2 QR-verified activities + a trusted vouch; they still accept the disclaimer and add a profile photo themselves (`apps/community/dev_unlock.py`).
- Route changes from the merge: vouching, the founding seed, `member/trust/` and the disclaimer are Person 1's (the disclaimer body is `{version, guidelines, privacyPolicy, recordsKept}`); Voices' richer trust card is `GET community/trust/`; the admin vouch list is `GET admin/voices/trust/`.
- Public pages never get private data; the admin portal is a separate build (`vite.admin.config.ts`) meant for its own subdomain.

## Team split and what is open

All three backends are built and merged. Open:
- Multi-language content (the frontend has only the switch; the planned design is a `translations` JSON column per content row served by `?lang=`, see `PRD.md` open decisions).
- Wiring on the frontend; `backend/README.md` is Person 1's and does not list Persons 2 and 3's endpoints.
- Photo proof for pledges (S3 storage exists, the upload endpoint does not); whether a public pledge form needs the captcha (pledges are member-only today).
- The main admin has no `MemberProfile` under Person 1's model, so the main admin cannot author Voices posts (the code supports it when a profile exists).
- Hosting values; Person 1's `docs/TASK_1_12_STATUS.md` lists what still needs a staging environment.
