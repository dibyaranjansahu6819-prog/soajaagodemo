# ARCHITECTURE

How SOA JAAGO fits together. All three people's backends are now merged into `backend/`. Status labels: **built** = in the repo and tested, **planned** = not written yet.
Product rules live in `CLAUDE.md`; the rules code must follow are in `RULES.md`; this file explains the structure behind them.

## 1. Frontend and backend architecture

```
 Browser (React SPA, two builds)                  Django + DRF API  (/api/v1/)                          Services
┌──────────────────────────────┐  JSON / HTTPS  ┌──────────────────────────────────────┐          ┌──────────────────┐
│ site build   :5173           │ ─────────────► │ JWT auth → permission → throttle     │ ───────► │ PostgreSQL       │
│  public pages + member area  │  Bearer token  │ views (thin)                         │          │ Redis (cache,    │
│ admin build  :5174           │ ◄───────────── │   └─ services (the rules)            │          │  throttles,      │
│  main admin + local admins   │                │        └─ models / DB constraints    │          │  Celery broker)  │
└──────────────────────────────┘                │ audit log + notifications (Person 1) │          │ S3 / R2 (files)  │
                                                └──────────────────────────────────────┘          │ Celery worker    │
                                                                                                    └──────────────────┘
```

**Frontend** (`soa-jaago/`): React 19 + Vite + TypeScript. One codebase, two builds: the member/public site and a separate admin portal (`vite.admin.config.ts`) meant for its own subdomain. Trilingual (EN / हिंदी / ଓଡ଼ିଆ). **Today it runs on mock data in `src/data/` and `src/member/` plus `jaago_*` `localStorage` keys; it is not wired to the API.** Wiring means replacing those with API calls and adding the sign-in flow (section 4).

**Backend** (`backend/`): Django 5.2 + DRF, one project, three owners:

| Owner | Apps | Status |
|---|---|---|
| Person 1 | `accounts` (Google login, admin login, sessions, profiles, onboarding, local admins, members directory, trust records, disclaimer), `audit`, `notifications`, `config/` (settings dev/prod, API layer, middleware, health, Celery, Sentry), Docker, load test | built |
| Person 2 | `content`, `posters`, `registrations`, `learning` (landing content, posters, registrations and waitlists, learning content, certificates) | built |
| Person 3 | `impact`, `attendance`, `community` (ledger, QR attendance, Voices) | built |

The whole project has ~1,700 tests. Layering inside every app, always in this direction:

`urls.py` → `*_views.py` (permission, throttle, serializer, call a service) → service module (`services.py`, `trust.py`, `voices.py`, `moderation.py`, `pledges.py`, …: **all rules here**) → `models.py` (constraints are the last line of defence).

**Seams between the three** (each is one small place, so a change on one side touches nothing else):

| Seam | Who calls whom |
|---|---|
| `apps/impact/hooks.py` | Person 3 → Person 1: `audit()` → `log_action`, `notify()` → `notify` |
| `apps/*/deps.py`, `content/admin_deps.py`, `learning/cert_deps.py` | Person 2 → Person 1 / Person 3: permission classes, audit, notify, badge level |
| `apps/impact/catalog.py` | Person 3 → Person 2: skill requests read from `content.SkillRequest` |
| `community/trust.py`, `community/summaries.py` | Person 3 → Person 1: `TrustRecord`, `is_trusted()`, the disclaimer |
| `config/api/plain.py` | Person 2 and 3's views keep plain camelCase JSON (see section 9) |

## 2. Page rendering: CSR, SSR, SSG, ISR

**The frontend is pure client-side rendering (CSR).** Vite builds static files (HTML shell + JS bundle); the browser renders everything. There is no SSR, no SSG and no ISR, and the Django API never renders HTML (there are no templates, no Django admin site and no sessions in the project).

- Consequence: public pages are not server-rendered, so link previews and search engines depend on the JS running. If SEO or link previews on the landing page matter, the options are build-time prerendering of the few public routes (SSG) or moving the landing page to a framework with SSR. That is a product decision, not made yet.
- Freshness for public content is handled at the API instead of at render time: public read endpoints send `Cache-Control: public, s-maxage=60` (see section 8), which gives ISR-like behaviour for data without server rendering.
- Admin portal: CSR only, never indexed, served from its own origin.

## 3. API routes and request-response flows

Base `/api/v1/`, 202 routes. Errors are always `{"error": "message"}` (validation errors add `"fields"`). Every list is paginated and capped. The full list is generated from the code by `apps/test_route_audit.py`'s walker; the table below groups it.

| Area | Routes (examples) | Who |
|---|---|---|
| Sign-in (Person 1) | `auth/google/`, `auth/refresh/`, `auth/logout/`, `auth/csrf/`, `auth/me/`; admins: `auth/admin/{login,refresh,logout,change-password}/` | open, then the token |
| Members (Person 1) | `member/onboarding/`, `member/profile/`, `member/profile/avatar/`, `member/vouch/`, `member/trust/`, `member/disclaimer/`, `member/notifications/…` | member |
| Admin people (Person 1) | `admin/local-admins/…`, `admin/members/…`, `admin/trust/` and `admin/trust/founding/`, `admin/members/<id>/trust-chain/` | main admin |
| Member impact (Person 3) | `member/impact/`, `contributions/`, `log-hours/`, `donations/`, `pledges/`, `skill-offers/`, `learning/`, `member/qr/`, `game-complete/`, `game-board/` | member |
| Attendance (Person 3) | `attendance/scan/`, `manual/`, `today/` | attendance team or main admin |
| Voices (Person 3) | `community/posts/`, `posts/<id>/{replies,vote,save,view}/`, `community/access/`, `community/trust/`, `community/reports/`, polls, updates | public read, member write |
| Admin Voices and ledger (Person 3) | `admin/verification/…`, `admin/donations/`, `admin/members/summary/`, `admin/voices/trust/`, `admin/trust/<id>/{chain,revoke,contact-voucher}/`, `admin/trust/flags/`, `admin/moderation/…`, `admin/mutes/`, `admin/polls/`, `admin/updates/` | main admin |
| Landing content (Person 2) | public: `public/{events,missions,sos,stats,gallery,videos,legends,pledges,pillars,initiatives,map-markers,growth,site-content,teaching-log}/`, `public/track/`; admin CRUD under `admin/…`, `admin/sos/<id>/responders/`, `admin/legends/annual-reset/`, `admin/site-content/<key>/`, `admin/analytics/`, `admin/activity/` | public read, main-admin write |
| Member content (Person 2) | `sos/<id>/respond/`, `pledges/<id>/like/`, `me/pledge-likes/`, `member/{mission-briefs/<id>,event-dispatch,live-wire}/`, registrations, certificates, posters, learning | member, event team |

Status codes are used deliberately: 400 invalid, 401 not signed in, 403 not allowed, 404 not found, **409 already done / conflict**, **429 a limit was hit**, 503 a dependency (Redis, the certificate worker) is unavailable and the request is refused rather than let through unchecked.

**Flow: sign in, then act.**
1. A member signs in with Google (`POST auth/google/`, ID token checked against `GOOGLE_CLIENT_ID`); admins use e-mail, password and a captcha (`POST auth/admin/login/`).
2. The response carries a short-lived **access token** (about 15 minutes). The long-lived **refresh token** travels only in an HttpOnly cookie, rotates on every refresh and is blacklisted on logout.
3. Every call sends `Authorization: Bearer <access token>`. A refresh needs the CSRF token from `auth/csrf/`.

**Flow: a member checks in at an event (the hot path).**
1. The member's phone gets its secret from `GET member/qr/` and works out a 6-digit code that rotates every 15 s; the QR is `JAAGO|<jaagoId>|<memberRef>|<code>`.
2. Attendance admin (or the main admin) scans it: `POST attendance/scan/` (throttle `scan`).
3. The view checks the role, the service checks the event is `LIVE` and verifies the code (current or previous step, constant-time compare).
4. In ONE transaction: `record_activity()` inserts a `Contribution(source=qr)`, the audit row is written, and the member is notified ("You're marked present"). If any step fails, none of it stays.
5. The unique constraint `uniq_checkin_member_event` makes a double scan fail with `IntegrityError` → **409**, nothing else changes.
6. The response includes the member's name, JAAGO ID and photo so the desk can see who it is.

**Flow: a Voices post.** `POST community/posts/` → access check (SOA student, disclaimer accepted, profile with a photo, trusted, 2 QR-verified activities if vouched rather than added by the main admin, not muted or revoked) → plain-text validation → daily quota claimed with a conditional `UPDATE` on `DailyUsage` → `Post` created → audit row. Any refusal leaves no row and no used quota.

## 4. Authentication and authorization

**Authentication (Person 1, built).**

| | Members | Admins (main and local) |
|---|---|---|
| Sign in with | Google ID token | e-mail + password (Argon2) + captcha (Turnstile or reCAPTCHA) |
| Access token | JWT, ~15 min, `Authorization: Bearer` | same, with an admin `realm` claim |
| Refresh | HttpOnly cookie `jaago_refresh`, path `/api/v1/auth/` | own cookie `jaago_admin_refresh`, path `/api/v1/auth/admin/` |
| Safeguards | accounts matched on Google's `sub`, never on e-mail alone | lockout after 5 failures for 15 minutes; a temporary password must be changed before anything else works |

- The token's **realm** must match the account's role: an admin token never opens a member endpoint and the reverse. A refresh token is never accepted as an access token. A disabled account loses access at once.
- Roles are columns on the user: `User.role` (`member` / `main_admin` / `local_admin`) and `User.team` (`attendance` / `events`, local admins only). A database check constraint makes a local admin without a team impossible.

**Authorization (default-deny).**
- `DEFAULT_PERMISSION_CLASSES = DenyAll`: a view that forgets its permission refuses everyone. `apps/test_route_audit.py` fails if any route falls back to it, and fails if a new route becomes open to the public without being added to a reviewed list.
- Classes (`apps/accounts/permissions.py`): `IsMember`, `IsMainAdmin`, `IsAttendanceAdmin`, `IsEventAdmin`, `IsTrustedMember`, `IsOnboardedMember`. They combine with `|` (the scan endpoint is `IsAttendanceAdmin | IsMainAdmin`). Roles never imply each other. Person 3's member views use `IsMemberWithProfile` (`accounts/profiles.py`): the same rules, but it loads the profile once and leaves it on the user.
- **Object-level**: member endpoints always use `request.user.member_profile`; there is no member id parameter to tamper with. A member's private profile (registration number, mobile, e-mail) is readable only by them and the main admin.
- **Voices access** is a computed level (visitor, not-soa, needs-disclaimer, needs-profile, pending, revoked, muted, trusted), evaluated server-side on every write. Reading is public; reporting and voting need any signed-in member.
- **Trust** (see section 5): who is trusted and who accepted the disclaimer are Person 1's append-only records; Voices adds "pending until 2 verified activities" and revocation on top.
- Public read views set `authentication_classes = []`, so they never read a token or set a cookie.

## 5. Database schema and relationships

SQLite on a laptop, **PostgreSQL in production** (also behind PgBouncer). `MemberProfile` is the hub; nearly everything hangs off it.

```
User 1──1 MemberProfile ─┬─< Contribution ─┬─1 Donation          (impact: the ledger)
 (role, team)            │                 ├─0..1 PledgeEntry
 │                       │                 └─1 SkillOffer
 ├─ GoogleIdentity       ├─< GameCompletion, WeeklyGamePoints   ← leaderboard counter
 ├─ AdminProfile         ├─1 LearningProgress
 └─< Notification        ├─1 TrustRecord  (member, vouched_by → User)       Person 1: append-only
                         ├─< DisclaimerAcceptance (member, version)         Person 1: append-only
                         ├─1 TrustRevocation, ─< VoucherFlag                Person 3: Voices-only extras
                         ├─< Post ─┬─< Reply ──< ReplyLike ; PostVote, SavedPost, Report, Draft, DailyUsage, Mute
                         └─< PollVote ─ PollOption >─ Poll
   Event ──< Contribution (nullable FK)        ModerationLog, OfficialUpdate (admin-written)
   AuditLog (append-only, actor SET_NULL + stored e-mail)
```

Key design facts:

- **`Contribution` is the single activity ledger.** Kinds: mission, event, donation, skill, campaign. Sources: qr, manual, self, desk, pledge, admin. Status: PENDING / VERIFIED / REJECTED. `record_activity()` is the only writer. **There is no score or points table**; badges, goal progress and counts are derived from verified rows.
- **The only points** are `WeeklyGamePoints` (10 per game per day, four games), a running counter for the weekly leaderboard.
- **Person 1's identity tables**: `User` (e-mail login, no username), `MemberProfile` (JAAGO ID `JG-YYYY-NNNN…` from a locked yearly counter so two sign-ups never share one, a unique 10-digit registration number, mobile, semester 1–8, avatar as a file, `is_leader`, and two fields Person 3 added: `qr_epoch` and `blood_group`), `JaagoIdSequence`, `GoogleIdentity`, `AdminProfile`.
- **Trust**: a `TrustRecord` exists for a member a main admin seeded or a trusted member vouched for; its chain always ends at a main admin and can never be cut (foreign keys are PROTECT, rows cannot be edited or deleted). `DisclaimerAcceptance` is one row per member per version. **Revocation is not Person 1's concept**, so it lives in `community.TrustRevocation` beside the records, which never change. Revoking does not cascade to the people that member vouched.
- **Audit**: `AuditLog` rows cannot be edited or deleted through the ORM; secrets in `extra` are redacted.
- **Person 2's content tables** (app `content`): Event, Mission, SOSAlert, GalleryItem, Legend, Video, Pledge, SiteStat, PlatformSetting (exam freeze, current legends year), Campaign, SkillRequest, PillarDef, Initiative, MapMarker, GrowthPoint (one row per month), MissionBrief and EventDispatch (one per mission / event), WireItem, SiteContent (About/Why sections as validated JSON), TeachingSession; member-owned `SOSResponse`, `PledgeLike`, `RouteView`. `registrations`, `posters` and `learning` have their own tables. `Legend.cohort` is the academic year ("2026-27"); blank means the current year until the annual reset stamps it.
- **`impact.PillarTotal`** is a running total of VERIFIED contributions per pillar for the admin analytics, updated with `F()` in the only two places a contribution becomes verified, skipping rows with no pillar (every check-in); `manage.py rebuild_pillar_totals` repairs drift.
- Admin foreign keys use `SET_NULL` (history survives deleting an admin); member-owned rows `CASCADE`.
- **Migrations.** Person 1's, Person 2's, `audit`'s and `notifications`' histories are never regenerated; new changes are new migrations (Person 3 added `accounts.0009` for its two profile fields). Person 3's `impact` and `community` initial migrations are still deleted and regenerated while nothing is applied anywhere real (see `CLAUDE.md`); switch to additive the day any is committed or applied.

## 6. Database queries and indexing strategy

Rule: **no endpoint counts or sums across all members per request.** Counters are kept on write; reads use an index and a bounded page. Person 1's directory pages come without a COUNT (`hasNext` instead); its prefix searches use `varchar_pattern_ops` indexes on PostgreSQL.

| Query | Index / mechanism |
|---|---|
| Member's own impact | `Contribution (member, status)` |
| Admin verification queue | `Contribution (status, created_at)` |
| Check-ins for one event / today | `(event, source, created_at)`, `(source, created_at)` |
| Feed: latest / by theme / popular / most viewed | `Post (hidden, -created_at)`, `(hidden, theme, -created_at)`, `(hidden, -score)`, `(hidden, -views)` |
| A member's posts / a reply thread | `Post (author, -created_at)`, `Reply (post, created_at)` |
| Weekly leaderboard | `WeeklyGamePoints (week_start, -points, member)`: rank from the index |
| Moderation queue | `Report (resolved_at, post)`, `(resolved_at, reply)`; daily report cap `(reporter, created_at)` |
| Vouches given / voucher flags | `TrustRecord (vouched_by, -id)`, `VoucherFlag (contacted_at, created_at)` |
| Directory search by ID, name, registration number, e-mail | Person 1's prefix indexes on `jaago_id`, `name_search`, `reg_no`, `email` |
| Public updates / SOS responders / my pledge likes | `OfficialUpdate (is_active, -created_at)`, `SOSResponse (alert, created_at)`, `PledgeLike (member)` |
| Page-view chart, teaching log, Live Wire | `RouteView (day, route)`, `TeachingSession (event, date)`, `WireItem (-created_at)` |
| A member's notifications | `Notification (member, -id)`, `(member, read_at, -id)` |

- Counters updated with `F()` in the same transaction as the event: `Post.score`, `Post.views`, `PollOption.votes`, `WeeklyGamePoints.points`, `DailyUsage`, `Pledge.like_count`, `SOSAlert.responded_count`, `PillarTotal`, `RouteView.views`. The landing growth chart is a monthly snapshot (`manage.py snapshot_growth`), never worked out per request.
- Views use `select_related` / `prefetch`; hot endpoints have `assertNumQueries` tests so an accidental N+1 fails the suite. (A test that signs in with `force_authenticate` skips the token's user lookup, so its count is one lower than a real request's.)
- Postgres sorts NULL first in `DESC`, so nullable aggregates are wrapped in `Coalesce`. A correlated subquery (`Exists` with `OuterRef`) inside an aggregate's `filter=` gave wrong counts: use a join there.
- Multi-valued exclusions use `exclude(pk__in=Subquery)` (plain `exclude()` through a reverse relation also drops rows with no related rows).

## 7. Transactions and data consistency

The database is the arbiter; Python checks are for friendly messages, constraints are for correctness.

- **One vote / one report / one check-in / one pledge per challenge / one active mute / one trust record per member**: unique and partial-unique constraints.
- **Check constraints**: hours 0–24, donation quantity 1–500, votes ±1, a report targets exactly one of post/reply, no self-vouch, a local admin has exactly one team, JAAGO ID and registration number formats, a disclaimer needs all three boxes.
- **Conditional `UPDATE … WHERE`** claims quotas and moves state (a daily limit is claimed only if under the cap; a verification decision only applies if still PENDING), so two concurrent requests cannot both win. The JAAGO ID counter row is locked while an ID is issued.
- **`transaction.atomic()` savepoints** around the insert; `IntegrityError` is caught and turned into **409**.
- **The audit row is written in the same transaction as the change** (Person 1's rule): if the audit write fails, the change rolls back and the error reaches the caller. `apps/community/test_audit_in_transaction.py` checks this for every audited write of Person 3's apps.
- **Counters and the row they describe change in the same transaction**, so they cannot drift.
- **SOS respond and pledge likes** rely on a unique constraint (one per member) and turn a repeat into 409; the alert row is locked while it is checked.
- **The legends annual reset** locks the settings row, stamps this year's legends, then moves the current year forward, all in one transaction.
- **A public GET never writes.**
- **Optimistic concurrency** on learning progress: PUT carries `version`; a stale write gets 409 with the current data.
- **Notifications** are written in the caller's transaction too.
- A refused request leaves nothing behind (no row, counter or used slot); tests assert it.

## 8. Caching and state management

**Server**
- Public read views set `Cache-Control: public` so browsers and the CDN absorb repeat reads. Person 2's public content API caches each response 60 s in the Django cache, keyed by host, endpoint and query string, with a version counter an admin write bumps so a change shows at once; a cache hit makes no database query. A middleware removes `Vary: Cookie` and any cookie from `/api/v1/public/` so a shared cache can keep one copy.
- **Redis** (`REDIS_URL`) holds the cache, the throttle counters and the Celery broker. Production refuses to start without it. If Redis is down, a request is refused with a clean 503 (fail closed: throttling is never skipped). Without `REDIS_URL` (a laptop) a per-process memory cache is used.
- Tests clear the cache in `ApiTestCase` because throttle counters are keyed by user id.

**Client** (today): `localStorage` `jaago_*` keys and mock modules. After wiring: the server is the source of truth; the client keeps only per-viewer conveniences (language, theme, unsent drafts) and the access token in memory. Learning progress is the one deliberate client-owned document, synced with version-checked PUT.

## 9. Error handling and validation

- One exception handler (`config/api/exceptions.py`) turns every error into `{"error": "message"}` with the right code; clients show the message directly. Validation errors add `fields`. Stack traces are never returned; an unhandled error returns a JSON 500.
- **Two JSON conventions, kept apart on purpose.** Person 1's views use the project default: responses are converted to camelCase and request bodies to snake_case (`config/api/renderers.py`, `parsers.py`). Person 2's and Person 3's views were written with camelCase names everywhere and carry free-form documents (the Learn tab's progress, About/Why copy) whose keys must not be rewritten, so they use plain JSON (`config/api/plain.py`, or explicit parser and renderer classes). The frontend sees camelCase from both. Moving everyone to one convention is a project decision.
- **Validation is explicit serializers**: never `fields = '__all__'` on a writable model. Clients can never write status, points, badges, role, team, `verified_by`, counters or `hidden`.
- **Plain text only** in user content: no HTML tags (`<[a-zA-Z/!?]`, so `a < b` is fine) and no control characters; length limits tested at the boundary. Free-form admin JSON is checked for shape, size, depth, markup and link schemes before it is saved.
- **ASCII-only for identifiers, codes and dates** (`re.ASCII`, `.isascii()`), because `\d` / `isdigit()` accept other scripts' digits and `hmac.compare_digest` raises on non-ASCII.
- Uploaded avatars are decoded and re-encoded as JPEG under a random name; the client's file name and type are never trusted.

## 10. Security, scalability and deployment

**Security**
- Server decides everything that counts; clients send intent, not results.
- Short-lived access tokens, rotating blacklisted refresh cookies, CSRF on the cookie endpoints, a separate admin realm and cookie, Argon2 passwords, admin lockout, captcha on admin login (a missing captcha secret answers 503, never "allow").
- Attendance uses a **rotating HMAC-SHA256 TOTP** (15 s step, current + previous accepted; secret derived from `QR_SECRET_KEY` + per-member `qr_epoch`), never a static QR. Typed IDs also need the code. Ten wrong codes in 5 minutes lock the scanner out for that member. Dead phones go through a logged manual override (reason ≥ 10 chars, 60 per admin per event).
- Throttles (rates in `config/settings.py`, tuned after the load test): anonymous 120/min, user 240/min, Google sign-in 40/min per IP, admin login 10/min per IP, vouch 20/hour, onboarding 10/hour, `scan` 120/min, `qr` 30/min, `manual` 20/min, `member-write` 60/min; Person 2 adds its own (public reads 600/min per IP, admin writes 60/min, refused admin attempts 30/min per IP, page tracking 120/min).
- Private fields (registration no., mobile, e-mail, blood group) appear only to the owner or the main admin. Local admins see what their work needs: the attendance desk sees a member's name, photo and JAAGO ID; the events team sees no member data.
- Moderation: 3 member reports auto-hold an item; keep restores it; remove-and-mute hides it, mutes the author and flags the voucher. Every decision is logged in `ModerationLog` and the audit log.
- Secrets come from the environment (`.env.example` lists them). Production refuses to start on a short or placeholder `SECRET_KEY`, without its own `QR_SECRET_KEY` (32+ characters, not the `SECRET_KEY`), with SQLite, without Redis, with a non-https origin, with the captcha bypass on, or with the load-test database set. `.env`, `db.sqlite3`, `media/`, `.venv/`, database dumps and load-test tokens are never committed.
- `manage.py check --deploy` is clean under the production settings (only the "SENTRY_DSN is empty" notice until a DSN is set).
- **Still open**: file storage for pledge photo proof (the S3 storage exists; the upload endpoint does not), a captcha decision for any public pledge form (pledges are member-only today), and the hosting values (no provider chosen).

**Scalability** (target: 10,000 members; Person 1's load test seeds 100,000)
- Reads are index-backed and paginated; writes touch O(1) rows; counters instead of aggregates; leaderboard rank from an index; hot-path query counts are tested.
- Stateless API workers (gunicorn) behind a load balancer; state lives in PostgreSQL (optionally behind PgBouncer) and Redis.
- Known limits: trending looks back 30 days only; revoking trust does not cascade to people that member vouched; a member who was only vouched for (not added by the main admin) can vouch for others straight away under Person 1's rule (a record is enough), even while "pending" for posting.

**Deployment** (Person 1's files, built)
- Frontend: two static builds (`npm run build`, `npm run build:admin`) to a static host/CDN, admin on its own subdomain.
- Backend: `Dockerfile` (installs the hash-pinned `requirements.lock`), `docker-compose.yml` (web, Celery worker, PgBouncer, PostgreSQL, Redis), `gunicorn.conf.py`, `config.settings_prod`. `docs/DEPLOYMENT_CHECKLIST.md` and `docs/BACKUP_RESTORE_RUNBOOK.md` are the release steps. `requirements.lock` must be regenerated (command in its header) whenever `requirements.txt` changes.
- Background jobs: a Celery worker (`celery -A config worker`, broker from `CELERY_BROKER_URL` or `REDIS_URL`) for certificate PDFs, and a monthly scheduled run of `manage.py snapshot_growth`. Without a broker, certificates are made inside the request on a laptop only; production refuses eager mode.
- Run Person 2's concurrency tests (`apps.registrations.tests.test_concurrency`) against PostgreSQL before launch: they are skipped on SQLite.
- Planned, not built: dynamic multi-language content. Admin-edited text would keep English in its columns and the other languages in a `translations` JSON column on the same row, served with `?lang=hi|or` and falling back to English (the public cache already keys on the query string). An optional Google Translation step would run on admin save, server-side only, and mark text as machine-translated until an admin reviews it.
- Before launch: the checklist above, a load test at target scale, and switching Person 3's migrations to additive.
