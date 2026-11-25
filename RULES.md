# RULES

Coding standards, security rules and constraints for this repo. Each rule is a **MUST** or **MUST NOT**; if you must break one, say why in the PR. Commands and layout are in `CLAUDE.md`; reasons are in `ARCHITECTURE.md`.

## 1. Product rules (never break)
1. MUST NOT add a JAAGO score or a points ledger. The only points are the Learn & Act game board (10 per game per day, four games).
2. The server decides everything that counts. Clients MUST NOT be able to write status, points, badges, role, team, `verified_by`, counters or `hidden`.
3. Attendance MUST use the rotating 15-second code, never a static QR. A typed ID also needs the code. Dead phones go through the logged manual override only.
4. Voices posting MUST require every gate: SOA student, disclaimer accepted, registration no./phone/photo, trusted (a Person 1 trust record with an intact chain), and, for a member who was vouched for rather than added by the main admin, 2 QR-verified activities. A revoked or muted member cannot post.
5. User content is plain text only: no HTML tags (`<[a-zA-Z/!?]`, so `a < b` stays valid) and no control characters.
6. Private fields (registration no., mobile, e-mail, blood group, others' JAAGO ID) MUST NOT appear in public or peer-facing responses. A local admin sees only what their work needs; the events team sees no member data.
7. Every admin write MUST be audited, and the audit row MUST be written in the same transaction as the change (see section 2).

## 2. Backend code
- `record_activity()` is the **only** writer of the activity ledger. Do not create `Contribution` rows elsewhere.
- Rules go in the service module, not the view. Views stay thin: permission, throttle, serializer, one service call.
- Use explicit serializer fields. MUST NOT use `fields = '__all__'` on a writable model.
- JSON is camelCase on the wire. Errors are `{"error": "message"}`. Use codes deliberately: 400 invalid, 401 anonymous, 403 forbidden, 404 missing, **409 already done / conflict**, **429 a limit**, 503 a dependency is down.
- **Plain JSON for Person 2's and Person 3's views.** The project default parser rewrites camelCase request keys to snake_case and the renderer rewrites response keys. Views written with camelCase names MUST use `config.api.plain.PlainAPIView` (or explicit `JSONParser` and `JSONRenderer`), or their input is silently dropped. Person 1's views keep the default.
- Every view sets a permission class explicitly (the project default is `DenyAll`). Take it from `apps/accounts/permissions.py`; compose with `|`. A member view that reads `request.user.member_profile` uses `IsMemberWithProfile`. Public read views set `authentication_classes = []` and a public `Cache-Control`. `apps/test_route_audit.py` fails on a route that falls back to deny-all or on a new open route that is not on its reviewed list: add a route to that list only after deciding whether it needs a throttle, a captcha and a cache rule.
- Every list MUST be paginated with a capped paginator. Never return an unbounded list.
- **Scale rule:** no endpoint may count or sum across all members per request. Keep running counters (`Post.score`, `PollOption.votes`, `WeeklyGamePoints`, `DailyUsage`) updated with `F()` in the same transaction; rank from indexed lookups. Use `select_related` / `prefetch_related`.
- Races: rely on database unique/check constraints, conditional `UPDATE … WHERE`, and `transaction.atomic()` savepoints. Catch `IntegrityError` and return 409. Do not rely on "check then insert".
- **`audit()` goes INSIDE the `with transaction.atomic():` block of the write** (`apps/impact/hooks.py` calls Person 1's `log_action`). It does not swallow errors: if the audit row cannot be written, the change rolls back. `notify()` also writes in the caller's transaction and silently skips someone who cannot be notified.
- Person 3 does not write `TrustRecord` or `DisclaimerAcceptance` (Person 1 owns them, append-only). Voices extras (revocation, voucher flags, the pending rule) live in `apps/community`.
- Skill requests are read from Person 2's table and challenges are still hard-coded; both stay behind the four functions in `impact/catalog.py`. Person 2's apps reach Person 1 and Person 3 only through their `*_deps.py` files.
- **A public GET never writes** to the database. A counter changes only on an explicit member action, with `F()` in the same transaction as the row it counts.
- Page-view tracking counts only pages in the allow-list in `content/tracking.py`; a stranger's value is refused, never stored.
- Admin-edited free-form JSON (About/Why copy) is checked for shape, size, depth and markup before it is saved, and an unknown section is refused.
- Add throttle scopes to `REST_FRAMEWORK["DEFAULT_THROTTLE_RATES"]` in `config/settings.py` (env-overridable); write endpoints use `member-write`, scans `scan`, QR `qr`, overrides `manual`.

## 3. Input and security
- Validate everything at the boundary: types, lengths, ranges, allowed keys. Reject unknown keys.
- Identifiers, codes and dates: ASCII only (`re.ASCII`, `.isascii()`). `\d`, `\w` and `str.isdigit()` accept other scripts' digits, and `hmac.compare_digest` raises on non-ASCII.
- Compare secrets and codes with `hmac.compare_digest`. Never log codes, secrets or private fields.
- Do not use `bool` where a count is meant (`type(v) is int`); DRF `BooleanField` accepts "yes", "1", "on".
- Never commit `.env`, `db.sqlite3`, `media/`, `.venv/`, database dumps, load-test tokens, keys or tokens. Secrets come from the environment. Production needs its own `QR_SECRET_KEY` (32+ characters, not the `SECRET_KEY`); settings refuse to start otherwise.
- Object access: a member endpoint reads `request.user.member_profile`; it MUST NOT take a member id from the client.
- Admin actions are logged (`ModerationLog` for moderation, and `audit()` for every admin write).
- Do not weaken a security rule to make a test pass; fix the test.

## 4. Database and migrations
- Constraints express invariants (unique, check, partial-unique). Python checks are only for friendly messages.
- Postgres sorts NULL first in `DESC`: wrap nullable aggregates in `Coalesce`.
- Exclusions across multi-valued relations: `exclude(pk__in=Subquery)`, never a plain `exclude()` through the relation.
- Every new query path gets an index if it is on a hot list, and a query-count test.
- **Migrations (temporary policy):** while nothing is committed or applied, delete and regenerate `0001_initial` after a model change **for Person 3's `impact` and `community` only** (command in `CLAUDE.md`). **Never regenerate Person 1's (`accounts`, `audit`, `notifications`) or Person 2's (`content`, `posters`, `registrations`, `learning`)**: add a new migration with plain `makemigrations <app>`. **The moment migrations are committed or applied anywhere real, stop regenerating and write additive migrations everywhere.**
- After changing `requirements.txt`, regenerate `requirements.lock` (command in its header), then rerun the tests and `pip-audit`: Docker installs only the lock.

## 5. Testing
- Subclass `ApiTestCase`; use `make_member()`, `make_admin()`, `make_trusted()`, `accept_disclaimer()`, `client_for(user)` and `make_event()` (never `Event.objects.create(title=…)`: the event needs a date and start time). Person 2's admin tests use `AdminTestCase`. `client_for` signs in with `force_authenticate`; a flow that depends on authentication itself belongs in `apps/test_real_login.py` with a real token.
- Every audited write has a test that the audit row appears and that a failing audit write rolls the change back (`apps/community/test_audit_in_transaction.py`).
- Every endpoint: an *allowed* test and a *forbidden* test (wrong role, another member's data, anonymous).
- Test limits at the boundary, idempotency, and `assertNumQueries` on hot paths.
- A refused request MUST leave nothing behind (no row, counter or used slot); assert it.
- After adding a safety rule, break it temporarily, confirm a test fails, restore it.
- Run the full suite (`manage.py test`) before calling work done. Report failures as they are.
- Tests must not loop past a throttle (`member-write` is 60/min) or reuse one post for several reports (3 reports auto-hold it).

## 6. Frontend
- TypeScript strict; `npm run build` (runs `tsc -b`) and `npm run lint` MUST pass.
- The server is the source of truth once wired. `localStorage` is only for per-viewer conveniences (language, theme, unsent drafts) and MUST be wrapped in try/catch.
- MUST NOT show points, scores or "+N pts" anywhere outside the game board.
- Every user-visible string exists in English, हिंदी and ଓଡ଼ିଆ.
- Public pages MUST NOT receive or render private data. Admin code lives only in the admin build.
- Render user content as text, never as HTML (no `dangerouslySetInnerHTML` on user content).
- Update `soa-jaago/README.md` when changing components.

## 7. Workflow
- Do not commit, push or open PRs unless asked. Commit messages are short and say why.
- Keep changes small and in the owner's area (Person 1: accounts, audit, notifications, config; Person 2: content, posters, registrations, learning; Person 3: impact, attendance, community). When you must touch another person's code, keep it tiny, test it, and list it in `CLAUDE.md` ("What Person 3 added inside Person 1's code").
- Update `CLAUDE.md`, `ARCHITECTURE.md` or this file in the same change when you alter a rule or structure they describe.
- Prefer plain, explicit code over clever code. No dead code, no commented-out blocks, no TODOs without an owner.
