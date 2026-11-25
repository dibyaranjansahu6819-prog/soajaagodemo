# PRD: SOA JAAGO

Product requirements. How it is built is in `ARCHITECTURE.md`; the rules code must follow are in `RULES.md`. The original long-form spec is `docs/PRODUCT_SPEC.md`.

> **Note on the spec:** `docs/PRODUCT_SPEC.md` describes a Next.js + Supabase + Cloudflare stack. The team decided on **Django + DRF for the backend** and kept the React/Vite frontend. Where the two disagree on stack, this PRD and `ARCHITECTURE.md` win; the spec is still the source for page content and flows.

## 1. Purpose

SOA JAAGO ("People · Planet · Community") is a social-impact, volunteering and community platform for SOA students, faculty, NGOs and local volunteers. It lets people join missions and events, have their contribution **verified**, learn, and talk to each other, and it shows the university's impact to the public.

Goals
1. Make verified contribution visible and motivating without gamifying it into a score.
2. Make attendance and hours hard to fake and cheap for volunteers to run.
3. Give students a safe, moderated space (Voices) to share stories.
4. Let admins change the public site and member dashboard without a developer.

Non-goals: a points economy, payments or donations of money (donations are of **items**), a native mobile app, server-side rendering.

## 2. Users

| User | Who | Signs in with |
|---|---|---|
| Visitor | Anyone | no sign-in; sees the landing page and public Voices reading |
| Member | SOA student, local volunteer | Google (built) |
| Teacher / Organisation | Faculty, partner NGOs | not in v3: the backend has no teacher role (members, local admins and the main admin only); decide whether to add it |
| Local admin, attendance team | Runs the check-in desk at events | admin login |
| Local admin, events team | Runs missions and events | admin login |
| Main admin | Core committee | e-mail + password + captcha, lockout after 5 failures (built) |

## 3. Features and requirements

### 3.1 Public site (frontend; content owned by Person 2)
- Landing page with live counters, impact map (pillars, initiatives, map markers), monthly growth chart, gallery, Hall of Fame, Voices preview.
- **Hall of Fame by year:** "Legends of the Year" for the current academic year (1 August start), past years on request, and an all-time wall. The main admin's annual reset starts a new year.
- **SOS banner:** members can confirm they are ready to respond; the count updates at once.
- **Pledge wall:** members can like pledge cards.
- **About and Why JAAGO pages** are editable by the main admin (twelve sections, plain text only).
- **Event page** shows the day's teaching log.
- Trilingual: English, हिंदी, ଓଡ଼ିଆ. See *Open decisions* for how admin-edited text will be translated.
- Admins can edit landing content. **Public pages never show private data.**

### 3.2 Member dashboard
- **Impact:** 8 semester badges (entry semester + 1 per 6 months, max 8); events attended against a goal of **2.5 per semester**; list of verified activities. **There is no JAAGO score and no points ledger.**
- **Log hours / pledges / donations of items / skill offers:** a member submits; it stays **pending** until an admin verifies it. Skill offers earn no hours until verified. A member can hold at most 20 pending items.
- **Learn & Act:** four daily games (quiz, riddle, sprint, memory), 10 points per game per day, weekly Monday–Sunday leaderboard. These are the **only points in the product**. Learning progress (reading, paths, streaks) is saved per member and earns nothing.
- **My QR:** a code that changes every 15 seconds (see 3.3).

### 3.3 Attendance
- The attendance desk scans the member's QR. The 6-digit part is a rotating code; a screenshot expires in seconds.
- A typed JAAGO ID also needs the current code.
- Dead phone: a **logged manual override** with a written reason (at least 10 characters); capped per admin per event.
- A member can be checked in once per event. The desk sees the member's photo to confirm identity. A "today" list shows who has checked in.

### 3.4 Jaago Voices (community)
- Public reading. Posting needs: SOA student, accepted disclaimer, complete profile (registration no., phone, photo), a **vouch from a trusted member**, and **2 QR-verified activities**. A member added by the main admin is trusted immediately.
- Limits: members 3 posts and 20 replies a day; admins 10 and 100.
- Voting, saving, replying, drafts; feeds by latest, theme, popular, most viewed.
- Reporting is open to any signed-in member. **Three reports automatically hold a post** until an admin decides: keep (restores it), or remove and mute (hides, mutes the author, flags the voucher).
- Access levels the UI must show: visitor, not-soa, needs-disclaimer, needs-profile, pending, revoked, muted, trusted.
- Plain text only.

### 3.5 Polls and official updates
- Admins create polls and official updates; members vote once per poll; updates are public.

### 3.6 Admin portal (separate build, own subdomain)
- **Verification queue:** approve/reject, in batches; donations inventory.
- **Trust:** view the vouch chain, revoke, contact a voucher, see flags.
- **Moderation:** report queue, keep/remove, mute list, moderation log.
- **Members summary, polls, official updates, landing and dashboard content.**
- **SOS control with a live responder list** (name, blood group, time; main admin only).
- **Analytics:** engagement and hours per pillar, most-visited pages, and a recent-activity feed.
- **Mission briefs, event dispatch notes and the Live Wire** shown to members (a brief only to members who joined that mission's squad).
- Local admins see only their team's tools.

## 4. Business rules (summary; full list in `RULES.md`)
- The server decides everything that counts; clients never send status, points, badges, role or counters.
- Private fields (registration no., mobile, other members' JAAGO ID) never appear in public or peer responses.
- Every admin decision is logged.

## 5. Non-functional requirements
- **Scale:** 10,000 members; no request may count or sum across all members.
- **Security:** default-deny permissions, throttling on write and scan paths, constant-time code comparison, validated input, no secrets in the repo.
- **Integrity:** no duplicate check-ins, votes or reports even under concurrent requests.
- **Languages:** all user-visible text exists in three languages.
- **Accessibility and devices:** works on a phone at the event desk and on low-end handsets.

## 6. Success measures
- Share of event check-ins done by rotating code (target: nearly all; manual overrides stay rare and reviewed).
- Share of submitted activities verified within a set time (target to be agreed with admins).
- Voices: reports resolved within a day; share of posts held by mistake.
- Members reaching 2.5 events per semester.

## 7. Status and open decisions

| Area | Status |
|---|---|
| Backend: impact, attendance, community (Person 3) | built, tested, merged with Persons 1 and 2 (~1,700 tests together) |
| Login, profiles, onboarding, trust records, disclaimer, notifications, audit, hardening, Docker, load test (Person 1) | built and merged; hosting values not chosen; see `backend/docs/TASK_1_12_STATUS.md` |
| Events, landing content, posters, registrations, learning content, certificates (Person 2) | built and merged with Person 3's backend; certificates need a Celery worker (`CELERY_BROKER_URL`) |
| Newest-frontend extras (SOS responders, pledge likes, legends by year, impact map, growth chart, About/Why copy, mission briefs, Live Wire, teaching log, analytics) | built in the content app; the monthly growth snapshot needs a scheduler |
| Frontend wired to the API | not started (still mock data + `localStorage`) |

Open
1. **Pledge photo proof**: object storage (S3 / R2) is configured for production, but the member upload endpoint for proof photos does not exist yet. Also decide whether a public pledge form is wanted: pledges are member-only today, so no captcha is needed.
2. **Vouching rule.** Person 1's rule is that a trust record is enough to vouch, so a member who was vouched for can vouch for others while still "pending" for posting. If vouchers must have 2 verified activities first, it is a one-line change (and Person 1's tests change with it).
3. **Revoking Voices access** (Person 3, kept beside Person 1's append-only records) does not cascade to people that member vouched. Decide whether it should. Person 1's plan has no revocation at all, so check that the product owner wants it.
4. **Public-page SEO:** the site is client-rendered; decide if prerendering is needed.
5. **Multi-language content (not built).** Fixed interface text goes in `en.json`, `hi.json` and `or.json`; admin-edited text needs a dynamic design (translations stored with each row and served by `?lang=`, English as the fallback). Machine translation with a Google Translation key is optional, server-side only and needs an admin review step. Decision needed: build it, and whether to use machine translation at all. The frontend today has only the language switch, with no translated text.
6. **The main admin cannot author Voices posts**: under Person 1's model only members have a profile, and posting needs one. Official notices go through "official updates". Decide whether the main admin should post in Voices.
7. Frontend changes required: Google sign-in and the access token on every call, rotating-QR card and server-backed scanner, remove every "+N pts" label, the muted/revoked Voices states, admin Trust, Report-queue, Members and Donations screens, screens to create polls and official updates.
