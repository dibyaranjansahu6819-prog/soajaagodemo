# SOA JAAGO — Architecture & Component Map

> **Living document.** Every refinement to the app should update the matching section here
> (and add a line to the [Changelog](#changelog)). If you add, rename or remove a component,
> change it in the tables below in the same commit.

`soajaago.com` — a trilingual (EN / हिंदी / ଓଡ଼ିଆ) social-impact, volunteering and gamified
community platform for SOA students, faculty, partner NGOs and local volunteers across 8 pillars
(Self-Refinement, Village Development, Education, Environment, Health, De-Addiction,
Eradication of Evil Customs, Women Empowerment).

---

## 1. Folder layout (`D:\SA jaago\SOA_JAAGOO`)

```
SOA_JAAGOO/
├── README.md                     ← this file (architecture, component map, changelog)
├── docs/
│   ├── PRODUCT_SPEC.md           ← original long-form product spec (points, roles, moderation…)
│   └── PHASE1_IMPLEMENTATION_CHECKLIST.md
└── soa-jaago/                    ← ★ THE APP — everything that ships lives here
    ├── index.html                ← site entry · fonts · loads public/theme-init.js before paint
    ├── admin/index.html          ← admin portal entry → src/admin/main.tsx
    ├── package.json              ← dev = site :5173 · dev:admin = admin portal :5174 · build · build:admin · lint
    ├── vite.config.ts            ← site build → dist/
    ├── vite.admin.config.ts      ← admin build → dist-admin/ (see §13)
    ├── public/
    │   ├── theme-init.js         ← applies the saved / system theme before first paint (§15)
    │   └── images/               ← drift-wall/ (gallery), helix/ + kinetic/ (posters), community/, events/, footer/, why-jaago/, header.png, jaago-logo.png
    └── src/                      ← see §3
```

The design kits, raw `*.source.txt` dumps and page mock-up screenshots that the components were
ported from were removed on 2026-11-15 (they were never imported at runtime). They remain in git
history — e.g. `git show b35b187:helix-gallery-kit/README.md` — if you ever need one back.

> ⚠️ Always work in `D:\SA jaago\SOA_JAAGOO\soa-jaago` (run `npm` commands there).

---

## 2. Stack

| Layer | Choice | Notes |
|---|---|---|
| Build | **Vite 8** + `@vitejs/plugin-react` | `npm run dev` → member site http://localhost:5173 · `npm run dev:admin` → admin portal http://localhost:5174 |
| UI | **React 19**, **TypeScript ~6**, react-router-dom 6 | strict-ish tsconfig (`noUnusedLocals/Parameters`) |
| Styling | **Plain modular CSS** (one `.css` per component) + `src/styles/tokens.css` (light/dark theme tokens) + `src/styles/globals.css` | **No Tailwind / shadcn** — shadcn-style components are ported to plain CSS (see §6) |
| Theme | **next-themes 0.4.6** (pinned) — light · dark · system | see §15 |
| Motion | GSAP 3 (+ScrollTrigger, TextPlugin), Framer Motion, CSS keyframes | |
| 3D / WebGL | OGL + raw WebGL shaders, three / @react-three/fiber | ShaderWaves, GradientWaves, OceanicDrift, SkyShader, 3D JAAGO logo |
| Charts / maps | Recharts, Leaflet + react-leaflet | JaagoInAction, dashboards |
| Icons | lucide-react | |
| Lint | oxlint | `npm run lint` |
| Target backend | Supabase Pro (Postgres + Auth + Storage + Realtime + Edge Functions), Cloudflare Pages + Turnstile, Resend | currently **mock data** in `src/data/` |

---

## 3. `soa-jaago/src` structure

```
src/
├── main.tsx                      ← ThemeProvider (next-themes) → App
├── App.tsx                       ← router (see §4) + AppProvider
├── context/AppContext.tsx        ← language, events, demo auth/role state
├── data/
│   ├── mockData.ts               ← members, events, missions, legends, pledges, map markers, stats…
│   ├── communityData.ts          ← Jaago Voices: discussions, spaces, polls, updates, people, guidelines
│   ├── communityThreads.ts · communityIcons.ts ← threaded replies + shared kind/theme icons
│   ├── galleryData.ts            ← gallery photos + groupGalleryByEvent() (✎ set `event` per photo)
│   ├── aboutContent.ts           ← Our Story / Why JAAGO copy — ✎ PLACEHOLDERS for history, team, partners, milestones
│   └── initiatives.ts · videoLibrary.ts
├── hooks/useWobbleCardEnter.ts   ← GSAP elastic "wobble" entrance on scroll
├── lib/                          ← utils.ts (cn), tilt.ts (3D edge tilt + glare), qrcode.ts (zero-dep QR encoder)
├── member/
│   ├── memberAuth.ts             ← member Google sign-in (demo), profile, completion, QR payload
│   ├── memberImpact.ts           ← pillars, contributions, tiers, leaderboard, commitments, skill bites
│   ├── memberGames.ts · fieldManuals.ts
│   └── dashboard/                ← tabs (Home, Opportunities, Learn, Impact, Profile), PillarMandala, MemoryGame,
│                                   FieldLibrary, CountUp, fx.ts (reveal / spotlight / tab ink), shared.tsx
├── admin/                        ← ADMIN PORTAL app (§13): AdminApp, AdminShell, AdminLogin, MainOverview,
│                                   LocalAdminManager, AttendanceScanner, VideoLibraryManager
├── styles/tokens.css             ← light + dark theme tokens (§15) — imported first by globals.css
├── styles/globals.css            ← brand variables, .btn/.card/.badge utilities
├── pages/                        ← one page per route (+ .css); AdminDashboard / LocalAdminDashboard belong to the admin portal
└── components/
    ├── landing/                  ← landing-page sections (§5)
    ├── community/                ← Jaago Voices widgets (§7)
    ├── ui/                       ← reusable visual primitives (§6)
    └── layout/dashboardShared.css ← md-* sub-view styles for the admin dashboards
```

---

## 4. Routes (`App.tsx`)

| Path | Page | Who |
|---|---|---|
| `/` , `/donate` | `LandingPage` | public |
| `/login` | `LoginPage` — **members only** (students · locals · volunteers): human check → Continue with Google | public |
| `/onboarding` | `OnboardingPage` — first sign-in only: member type, age, profession, mobile, college/branch/year or area | new member |
| `/dashboard/*` | `MemberDashboard` — Home · Learn & Act · Community · My Impact · Profile (member card + QR) | member |
| `/admin/*`, `/local-admin/*`, `/faculty/*` | redirect to `/` — admins use the **separate admin portal** (§13); faculty/org dashboard removed | — |
| `/events`, `/missions`, `/events/:id` | `EventsPage`, `EventDetailPage` | public |
| `/community` | `CommunityPage` (Jaago Voices) — supports `?post=<id>` deep links | public |
| `/gallery` | `GalleryPage` — full Submission Gallery, event-wise | public |
| `/about` | `AboutPage` — **Our Story** (editorial) | public |
| `/why-jaago` | `WhyJaagoPage` — **Why JAAGO?** (cinematic) | public |
| `/legends` | `LegendsPage` | public |

**Admin portal routes** (`src/admin/AdminApp.tsx`, port 5174): `/login` → `AdminLogin`; `/admin/*` → `AdminDashboard` (main admin only); `/local-admin/*` → `LocalAdminDashboard` (local admins only). Each is guarded by the admin session.

---

## 5. Landing page (`pages/LandingPage.tsx`) — top to bottom

| # | Section | Component | Anchor id | Key elements / effects |
|---|---|---|---|---|
| bg | Fixed background below hero | `ui/ShaderWaves` *(default)*, `ui/OceanicDrift` or `ui/GradientWaves` | — | switch with `LANDING_BACKGROUND` in `LandingPage.tsx`. ShaderWaves = 21st.dev "Waves" at 30 % speed, drift 0.4, white → sky → blue with dark blue only at the bottom |
| — | Journey rail (desktop ≥1100px) | `landing/ScrollTrail` | — | right-edge progress rail; 7 Lucide-icon stops; **live % readout pill, glowing comet head with pulse ring, shimmer fill, ripple on reached stops, label peek when the active stop changes, magnetic hover (neighbours scale), reward stop wiggles + one-time confetti**; click to jump |
| 0 | Navbar | `landing/PublicNavbar` (+`ui/PillNav`) | — | pill nav (night preset in dark mode), search, Events, language switch, **Sun/Moon theme toggle**, Login |
| 0 | SOS strip | `landing/SOSMarquee` | — | Realtime-driven emergency marquee |
| 1 | Hero | `landing/HeroSection` | — | **first slide = today's Teaching Drive poster (event `e0`, LIVE, "Explore" → `/events/e0` with *What we taught today* session log from `TODAY_TEACHING_LOG`)**; typewriter headline synced to **`ui/FocusStackSlider`** (stacked focus carousel: sharp centre poster, blurred/faded neighbours; 5 s auto-slide; no arrows — click side poster / swipe / ←→; **metallic-orange round pause button** with countdown ring), `ui/ElectricBorder` event card, `ui/HeroPosterGallery` strip, primary CTA + rotating curiosity line (white halo for legibility) |
| 2 | Our live impact | `landing/CompactOurImpact` | `live-impact` | 4 Magic-Bento cards (People / Planet / Community / Action), cursor spotlight, click ripple, **`ui/DecodeNumber` 0.5 s decode**, **3D edge tilt (`lib/tilt.ts`) + glare + translateZ parallax layers, layered accent-tinted shadows, gradient icon tiles (Lucide — no emoji), gradient stat type** |
| 3 | JAAGO in Action | `landing/JaagoInAction` | `impact-map` | `ui/ImpactMap` (Leaflet), growth chart (Recharts), `ui/MagicBento` pillar cards — **same 3D tilt/glare/depth treatment, Lucide pillar icons (GraduationCap, Sprout, HeartPulse, House, HandHeart, Palette) replacing the glyph emojis** |
| 4 | Community Spotlight | `landing/CommunitySpotlight` | `community` | **"Ideas of the week"** — top 3 trending Jaago Voices discussions (last 7 days by upvotes); kind/theme badges use the same Lucide icons as Jaago Voices (`data/communityIcons.ts`); upvote / reply (`MessageSquare`) / share (`Share2`); reply counts from the real thread; deep-links open the thread |
| 5 | Active Missions | `landing/ActiveMissions` | `missions` | **`ui/card-7` TravelCard** per mission — image zoom, details slide up, volunteers stat + progress + "Join Mission" revealed on hover (always shown on touch); GSAP wobble entrance; **3D edge tilt + moving glare** (`lib/tilt.ts`, wrapper `.missions-sec__tilt`) |
| 6 | Hall of Fame | `landing/HallOfFame` | `hall-of-fame` | top legends, yearly reset Aug 1 |
| 7 | Submission Gallery | `landing/SubmissionGallery` | `gallery` | **`ui/DomeGallery`** using the 79 `public/images/drift-wall/` photos — **frameless: the dome fades into the wave background through a radial mask (no box, no blur overlay); a clicked photo fills the whole section frame** (`openedImageWidth/Height="100%"`, `object-fit: cover`) |
| 8 | Pledge Wall & Donate | `landing/PledgeDonate` | `pledge-donate` | **finish-line reward badge** ("First Step: 10-second pledge → +10"), quick-pledge picker → claimed state (stored in `localStorage.jaago_pending_pledge` until login), in-kind donation tiles, QR pickup card |
| 9 | Footer | `landing/CTAFooter` → **`ui/DoodleCrewFooter`** | — | sketchbook footer: giant dry-brush **JAAGO** wordmark stamped letter by letter, hand-drawn crew living on the letters (eyes follow the pointer, click → they hop and talk), drifting **hearts / stars / leaves** (catch to pop), columns Missions · About · Community · Donate, actions **Join JAAGO** / **Explore Missions**, tagline "Together, We Create Change." Runs even with OS reduced-motion (`respectReducedMotion={false}`) |

Heading reveal: `LandingPage` splits section headings into words and slides them in with GSAP ScrollTrigger (`[data-word-slide]` + listed selectors).

**Fade Up on Scroll** (in `LandingPage.tsx`, components untouched): every landing section **except Submission Gallery and the CTA/footer** — impact header + cards, JAAGO in Action heading/tabs/panels, Community Spotlight heading + cards, Active Missions header (+ cards when the wobble is skipped), Hall of Fame header/podium/table, pledge badge + both pledge/donate panels — fades in and rises 40 px over **2 s** (`power3.out`, `start: "top 80%"`, 0.15 s stagger per row).

All anchored sections get `scroll-margin-top: 88px` (LandingPage.css) so jumps land below the navbar.

---

## 6. Reusable UI primitives (`components/ui`)

| Component | What it is | Notable props |
|---|---|---|
| `card-7.tsx` (`TravelCard`) | Plain-CSS port of the 21st.dev/shadcn **card-7** | original API (`imageUrl, imageAlt, logo, title, location, overview, price, pricePeriod, onBookNow`) + `badge, currency, ctaLabel, progress, accent` |
| `DomeGallery.tsx` | React Bits DomeGallery (JS-CSS version) ported to TS | drag ↔ rotate, drag ↕ tilt, inertia settle, **continuous left→right auto-rotate** (`autoRotateSpeed`), **cursor parallax** (`parallaxStrength`), **scroll-zoom after clicking in** (`zoomOnScroll`, `minZoom`, `maxZoom`), lightbox with caption + ✕/Esc/scrim close |
| `OceanicDrift.tsx` | Slow foggy ocean gradient (WebGL fbm shader + SVG grain) | `tone: 'light' \| 'deep'`, `speed`, `opacity`, `grain`, `resolution` (renders at 50 % res, ~30 fps) |
| `DecodeNumber.tsx` | Stat "decrypt" effect (digits scramble then lock left→right) | `value`, `duration` (500 ms), `replayKey` |
| `FocusStackSlider.tsx` | Hero poster carousel | controlled `activeIndex/onSlideChange`, `interval` (5000) |
| `ShaderWaves.tsx` | 21st.dev Shader Builder "Waves" (WebGL, zero deps) | `speed` (×export, 0.3), `drift` (0.4), `colors` (bottom→top — day / night palettes in `waveColors.ts`), `vignette`, `grain` |
| `GradientWaves.tsx` | 3D WebGL wave field (OGL) | older landing background option |
| `ElectricBorder.tsx` | animated electric border wrapper | |
| `HeroPosterGallery.tsx` | infinite poster strip at hero bottom | |
| `ImpactMap.tsx` | Leaflet Bhubaneswar map | |
| `MagicBento.tsx` | spotlight bento grid | |
| `PillNav.tsx` | animated pill navigation | |
| `SunMoonThemeToggle.tsx` | sun/moon theme toggle (arc swap + day/night sky), driven by next-themes | `size`, `duration` |
| `ThemeSwitch.tsx` · `SkyShader.tsx` | Our Story cloud/stars switch + sky — bound to the site theme | `checked`, `onChange` |
| `EyesButton`, `OwlCoach`, `PickerDrum`, `Bookshelf`, `GoldButton`, `SlideButton` | dashboard / landing micro-interactions | |
| `AuroraBackground`, `JaagoLogo3D`, `ModelViewer`, `ProfileCard`, `ReCaptcha`, `CaptchaCheck`, `QRCode`, `YouTubeMark` | sign-in, events header, profile and admin helpers | |

**Why `components/ui`?** It mirrors the shadcn convention: low-level, page-agnostic building blocks live in
`components/ui`, page sections in `components/<area>`. Components copied from shadcn/21st.dev
registries expect this path, so keeping it makes future copy-paste integrations drop straight in.

**Tailwind / shadcn note:** this project intentionally uses plain CSS. Components from shadcn-style
registries (which use Tailwind classes, `@/lib/utils`, `@/components/ui/button`) must be **ported**
to CSS like `card-7` was. If you ever want native shadcn instead:
`npm i -D tailwindcss @tailwindcss/vite` → add the plugin to `vite.config.ts` → `@import "tailwindcss";`
in `src/styles/globals.css` → add `"paths": { "@/*": ["./src/*"] }` to `tsconfig.app.json` + a matching Vite
`resolve.alias` → `npx shadcn@latest init`.

---

## 7. Jaago Voices — Community page (`pages/CommunityPage.tsx`)

Neo-brutalist theme (thick ink borders, hard offset shadows, flat yellow/purple/blue fills,
diagonal stripes, halftone). All styles in `pages/CommunityPage.css` under `.nb-voices`.

| Area | Element |
|---|---|
| Layout (v3) | **X-style**: sidebar + one wide feed (right poll rail removed). Masthead **fades and lifts away** as you scroll; a sticky feed bar (Home · search · Post) stays under the navbar and the search docks into it once the masthead is gone |
| Threads (v3) | click any post → **`community/ThreadView`**: sticky back bar, full post, reply composer, **nested replies with thread lines**; every reply has upvote + Reply (inline composer) + show/hide children. Data: `data/communityThreads.ts` (`THREADS`, `addReply`, `countReplies`). URL `?post=<id>` (landing spotlight deep-links straight into the thread) |
| Live poll (v3) | floating **poll notice** card (top-right, bottom on mobile) until the member votes or dismisses it; sidebar Poll item keeps its red blink |
| Masthead | tilted **JAAGO VOICES** logo block, tagline, plain white search (filters posts live), halftone photo (`public/images/header.png` — watermark removed by trimming the bottom text strip). Cover banner + search-bar image were removed as too cluttered (`jaago-voices-cover.webp` deleted 2026-11-15) |
| Left sidebar | Home · JAAGO Spaces · People Directory · Saved · My Drafts (n) · Idea of the Week · Community Guidelines · Poll — **Poll shows a smoothly blinking red alert while a LIVE poll is unvoted; stops after voting** (`localStorage.jaago_poll_votes`) |
| Home | Official Updates (collapsible) → **JAAGO Spaces — LIVE NOW** card (pop-art mic art `spaces-mic.webp`) (pulsing LIVE badge, sound rings, live listener count, emoji reactions that float up, Raise Hand, Join/Leave) → **Community Discussions** |
| Discussion filters | exactly **two dropdown buttons**: **Sort** (Trending / Latest / Popular / Most Viewed) and **Theme** (All + 8 pillars) |
| Post row | ▲/▼ votes, type + theme flairs, ✓ RESOLVED, author/org/badge/time, expandable body + reply box, Save / Share / Report, views |
| Poll view | LIVE and ENDED polls; pick → **Vote Now** → bars animate, "your vote" tag; ENDED shows 👑 winner |
| Spaces view | LIVE / SCHEDULED (Remind me) / ENDED (greyed, Read summary) |
| FAB | **Create Post** (bottom-right) with a shine sweep every 3 s → neo-brutal composer (type, theme, title, details) → Publish or Save draft |

Widgets live in `components/community/VoicesWidgets.tsx`: `FilterMenu`, `SpaceCard`, `PollCard`, `PostRow`, `CreatePostModal`.
Data: `data/communityData.ts` (`DISCUSSIONS`, `SPACES`, `POLLS`, `OFFICIAL_UPDATES`, `PEOPLE`, `COMMUNITY_GUIDELINES`, helpers `trendingScore`, `spotlightDiscussions`, `timeAgo`).

---

## 8. Our Story vs Why JAAGO?

Two different experiences — never route both nav items to the same page.

| | **Our Story** `/about` | **Why JAAGO?** `/why-jaago` |
|---|---|---|
| Purpose | who SOA JAAGO is | why it exists + invitation to join |
| Look | light editorial: serif display (Playfair), numbered sections, documentary photo collage, timeline | dark cinematic: full-screen hero (video slot + Ken-Burns poster), Archivo Black display type, scroll-scrubbed text, sticky photo storytelling |
| Sections | Our Story · Who We Are · Eight Pillars · Meet Our Team · Our Journey · Our Partners · Contact | Hero · The Reality · Our Belief · Our Principles · Our Approach · The Change We Envision · Final CTA |
| Content | `data/aboutContent.ts` — unverified items have `placeholder: true` and show an amber **Placeholder** tag on the page | same file; qualitative copy only (no statistics). Hero video slot: `public/videos/why-jaago-hero.mp4` (falls back to poster photo) |
| Effects (v2) | headline words rise from a mask, "awakens" gets an orange underline sweep; hero photos **wipe open** then **parallax** on scroll; reading-progress bar; side rail with active section (≥1500px); section rules draw and outlined numbers fill; doc photo curtain reveal; highlighter sweep on "Awaken"; **field-photo strip** drifting between sections (hover to pause/colour); pillar **icon tiles** (no emoji) rise in sequence; timeline line fills with scroll | — |

Nav labels (`PublicNavbar.tsx`): **Our Story** → `/about`, **Why JAAGO?** → `/why-jaago`. Direct URLs/refresh work in `vite dev`; on Cloudflare Pages, SPA fallback is automatic as long as there is no top-level `404.html`.

## 9. Full gallery (`/gallery`)

`pages/GalleryPage.tsx` groups `GALLERY_ITEMS` by `event` (falls back to `category`) → one section per event (heading + photos). Tiles have a Magic-Bento hover (cursor spotlight, glowing border, tilt + magnetism, click ripple). Click → lightbox (←/→ within the event, Esc / ✕ / backdrop to close). Landing "View Full Gallery" links here.

## 10. Data → backend mapping (planned)

| Mock (`src/data`) | Supabase target |
|---|---|
| `EVENTS`, `MISSIONS` | `events`, `missions` (+ RLS) |
| `LEGENDS`, `DEMO_MEMBERS` | `profiles` (score, badge tier, yearly reset Aug 1) |
| `DISCUSSIONS` | `voices_posts` (+ `voices_votes` unique per user/post, `voices_reports`) |
| `SPACES` | `voices_spaces` (Realtime presence for listeners) |
| `POLLS` | `voices_polls`, `voices_poll_votes` |
| pending pledge (`localStorage`) | on login → insert into `pledges`, award +10 via Edge Function |
| `GLOBAL_STATS` | materialised view for landing counters |

Point economy & tiers, roles, moderation rules and anti-cheat are specified in [`docs/PRODUCT_SPEC.md`](docs/PRODUCT_SPEC.md).

---

## 11. Conventions

- One component = `Name.tsx` + `Name.css` next to it; class prefixes per component (`nb-`, `jv-spot-`, `travel-card__`, `pd-`, `sg-`, `hero-`…).
- Animations: always provide a `prefers-reduced-motion` path. Exceptions (by product decision): DomeGallery auto-rotate (half speed), OceanicDrift (40 % speed), DecodeNumber (0.5 s, no movement), landing Fade Up, Our Story / Why JAAGO reveals.
- Unverified organisational facts (history, team, partners, milestones, statistics) must stay in `data/aboutContent.ts` with `placeholder: true` until confirmed.
- Images used by galleries live under `public/images/*` and are referenced by absolute path.
- No raw DB writes from the client once Supabase is wired; everything through RLS-protected tables / Edge Functions.

## 12. Members — sign-in, onboarding, dashboard, attendance QR

**Who can sign in on the member site:** students, local residents and volunteers. (The faculty/org dashboard was removed.)

1. `/login` → **human check** (`ui/CaptchaCheck`, demo) → **Continue with Google** (enabled only after the check).
2. **Returning member** → straight to `/dashboard`. **First sign-in** → `/onboarding` (asked once): member type (Student / Local resident / Volunteer), name, age, profession, mobile, and college + branch + year (students) or area (others). Saves the profile with **+50 onboarding** and opens `/dashboard?welcome=1`.
3. Profile is stored by `member/memberAuth.ts` (`localStorage.jaago_member_profile`, session `jaago_member_session`) — swap for Supabase `profiles` (RLS: own row only).

**Member dashboard v3** — a community participation & volunteering platform (not a game). Shell `pages/MemberDashboard.tsx` + `MemberDashboard.css` (`mdx-` / `mdp-`), tabs in `src/member/dashboard/`, shared context type `DashCtx` in `member/dashboard/shared.tsx`. Polish effects (sliding tab ink, scroll reveal, card spotlight, top-bar depth) in `member/dashboard/fx.ts`; counters via `CountUp.tsx`. The top bar carries the theme toggle.

| Tab | Contents |
|---|---|
| **Home** | welcome banner (header.png cover) with lifetime score + tier, **Member card** shortcut, profile nudge, **"Are you ready?"** band with the eyes button, **Impact mandala** (`PillarMandala`: 8-petal lotus in a Konark wheel — each petal = one pillar, fills from the centre with verified points, dotted when empty, full bloom when all 8 have points; hover / tap a petal for points, activities, hours and the next drive), **Get involved** (volunteer & events, donate, skill-based, campaigns, my activities), upcoming commitments, announcements |
| **Learn & Act** | tiles with streaks and ⓘ benefits: daily quiz (owl coach), riddle, math sprint (calculator), memory match, skill bites, Field Library bookshelf, take action |
| **Community** | Jaago Voices embedded |
| **My Impact** | lifetime score + tier reel (`PickerDrum`), verified stats with count-ups, contribution timeline, top-5 leaderboard with your rank, how points are earned, rewards & recognition |
| **Profile** (avatar) | **member card** with attendance QR, completion bar (+10 once), details, causes, skills, settings, sign out |

**Rewards (lifetime, verified points only)** — `member/memberContent.ts`: Active Contributor 100 (digital badge + certificate) · Community Builder 300 (silver medal + certificate) · Changemaker 600 (gold medal + merch eligibility) · JAAGO Champion 1000 (special recognition). Points: attendance +30, +5 per verified hour, donation +15, skill +20, commitment +10, onboarding +50, complete profile +10. Every contribution is stored as **pending** (`member/memberStore.ts`, `localStorage.jaago_member_ledger`) and only counts once verified. In the demo a dashed **"Demo: verify"** button stands in for the local admin / coordinator.

## 13. Admin portal (separate app)

| | |
|---|---|
| Run | `npm run dev:admin` → **http://localhost:5174** (member site stays on :5173) · build: `npm run build:admin` → `dist-admin/` |
| Production | deploy `dist-admin` as its own Cloudflare Pages project on e.g. `admin.soajaago.com`, ideally behind Cloudflare Access; add a `_redirects` rule `/* /admin/index.html 200` |
| Files | `admin/index.html`, `vite.admin.config.ts`, `src/admin/*` (shares components/data/context with the member site) |
| Layout | `src/admin/AdminShell.tsx` — shared shell for every admin role (grouped sidebar, role badge, jump-to search, notifications, View site). Main admin home: `src/admin/MainOverview.tsx`; local admins get a team home (attendance "Today" / events "Overview") in `LocalAdminDashboard`. Content: `VideoLibraryManager` (links for the public `/videos` page). |
| Where to run | Always from `D:\SA jaago\SOA_JAAGOO\soa-jaago`. On Windows `…\SOA_JAAGOO\SOA-JAAGO\soa-jaago` is the same path as `soa-jaago\soa-jaago` (case-insensitive) — that old nested copy was removed on 2026-11-14. If port 5174 is taken, run `npm run dev:admin -- --port 5176`. |

| Role | Login (demo) | Workspace |
|---|---|---|
| **Main admin** | `main@soajaago.com` / `Main@2026` + **reCAPTCHA** (face verification removed) | `AdminDashboard`: all page data (overview, missions, hero & poster manager, members, verification queue, SOS, donations, AI-flagged content, local admin requests, hall of fame, analytics), **Local Admins** (add with team, switch team, disable/enable, remove — `LocalAdminManager`), **Platform Settings** |
| **Local admin — attendance team** | `attendance@soajaago.com` / `Scan@2026` | `LocalAdminDashboard` → **Scan Attendance** (`AttendanceScanner`: camera + `BarcodeDetector` where supported, manual JAAGO-ID entry everywhere, duplicate guard, live check-in list) · Settings |
| **Local admin — event team** | `events@soajaago.com` / `Event@2026` | `LocalAdminDashboard` → **Hero Poster Updates** (poster JPG/PNG ≤ 5 MB, headline, description, LIVE/Upcoming, button label, date, time, venue, contact, live hero preview) → sent to main admin for approval · My Requests · Settings |

Admin session: `localStorage.jaago_admin_session`; local admin list: `jaago_local_admins` (demo). **Production:** Supabase Auth email+password, role/team from an `admin_users` table (RLS), reCAPTCHA token verified server-side (set `VITE_RECAPTCHA_SITE_KEY`; without it a demo check box is shown); never ship passwords in the bundle. Attendance scans call an Edge Function that checks the event is live, the member exists, prevents duplicates and awards points.

## 14. Security — must be done before launch

> ⚠️ **reCAPTCHA / Cloudflare Turnstile MUST be added.** `ui/CaptchaCheck` is only a demo stand-in.

- Render **Cloudflare Turnstile** (preferred, free) or **Google reCAPTCHA v3/v2** on: member `/login` (before Google sign-in), onboarding submit, admin `/login`, pledge, donation and every public form. Site key from `VITE_TURNSTILE_SITE_KEY`.
- **Verify the token server-side** (Supabase Edge Function with the secret key) before creating an account or accepting a form — the client check alone is not security.
- **Rate limiting:** events produce **bursts of 20–30 registrations within a minute** from the same venue Wi-Fi. Allow that (e.g. 40 sign-ups/min per IP, token-bucket) and block anything beyond; add a Cloudflare WAF rate-limit rule on the auth endpoints.
- Admin portal on its own sub-domain behind Cloudflare Access; enforce role checks with RLS, not just in the UI.

## 15. Light / dark theme

| Piece | Where | Notes |
|---|---|---|
| Provider | `src/main.tsx` | one **next-themes** `ThemeProvider`: `attribute="class"` (`html.light` / `html.dark`), `defaultTheme="system"`, `storageKey="jaago_theme"`; syncs across tabs. Its own inline script is rendered inert (`type="application/json"`) — the real pre-paint step is below |
| No-flash init | `public/theme-init.js` (in `index.html` `<head>`) | sets the class + `color-scheme` before first paint. Same-origin file, so a CSP only needs `script-src 'self'` (no inline script, nonce or hash) |
| Toggle | `components/ui/SunMoonThemeToggle` | left of Login in the navbar and in the dashboard top bar; Our Story's cloud switch sets the same theme |
| Tokens | `src/styles/tokens.css` | semantic tokens (`--bg --surface --text --line …`) **plus mix tokens**: existing styles keep their light colour inside `color-mix(in srgb, <light> var(--lm), var(--dk-…))`. In light mode every `--lm*` is 100 % → the original colour exactly; in dark mode they drop → navy palette with a hint of the original hue |
| Hand-tuned dark | `html.dark …` blocks at the end of each component's CSS | shader-waves night palette, hero poster floor, infinite-spiral glow, night map, Jaago in Action glass panels, PillNav `jaago-night` preset, inverted SOS ribbon, Voices / spotlight slate borders, aurora, impact mandala |

**Adding styles:** use the semantic tokens (`var(--surface)`, `var(--text)`, `var(--line)`…) for new
surfaces and text so they theme automatically; add a `html.dark` override only for art-directed pieces.
The admin portal stays light.

---

## Changelog

### 2026-11-15
- **Dark mode** across landing, public pages and the member dashboard (next-themes, `theme-init.js`, `tokens.css`, Sun/Moon toggle; Our Story sky follows the theme) — see §15.
- **Member dashboard:** Impact mandala on Home (replaces the radar), polish effects, "Member card" rename.
- **Repo clean-up:** removed the root design kits, `*.source.txt` dumps, mock-up screenshots, the stray root `package.json`, unused source (FacultyDashboard, DashboardLayout, DriftWall, VoyageSlider, KineticImageGrid, helix gallery, ImpactSection, Vite starter files) and 68 unused public images. `ARCHITECTURE_a.md` → `docs/PRODUCT_SPEC.md`; checklist → `docs/`. Site and admin builds are byte-identical apart from the removed images.

### 2026-11-14
- Admin portal refined: `AdminShell` for main + local admins, main-admin Overview, team homes for the attendance and event local admins, check-ins saved per day, Video Library.
- Member dashboard: Home / Learn & Act / Community / My Impact; 8-pillar radar (later replaced by the mandala), "Are you ready?" eyes button, Learn & Act tiles (quiz with owl coach, riddle, sprint, memory match, skill bites, Field Library bookshelf, take action) with daily streaks, tier picker drum, top-5 leaderboard with your rank.
- Public: Events redesign (photo hero + 3D logo), public read-only Jaago Voices with live feed, Our Story day/night sky, `/videos`, aurora sign-in, "JAAGO NOW" strip.
- Removed the stale nested `soa-jaago/soa-jaago` copy and the duplicate `soa-jaago/SOA_JAAGOO` README; `dist-admin/` is git-ignored.

### 2026-11-13 (2)
- **Logo:** new transparent JAAGO logo `public/images/jaago-logo.png` (+ `jaago-favicon.png`) everywhere (navbar, footer, login, onboarding, dashboards, admin).
- **Landing:** Active Missions cards get 3D edge tilt + glare; Community Spotlight → "Ideas of the week" with Lucide badges/actions shared with Jaago Voices; new **Doodle Crew footer** (`ui/DoodleCrewFooter.tsx`, JAAGO edition).
- **Jaago Voices:** X-style wide feed, right poll rail removed, floating live-poll notice, masthead melts away on scroll, sticky feed bar, threaded nested replies (`ThreadView`, `communityThreads.ts`), emoji → icons.
- **Our Story:** editorial motion — word reveals, photo wipes + parallax, progress bar, section rail, drawn rules, highlighter, field-photo strip, pillar icon tiles, scroll-filled timeline.
- **Member dashboard v3:** Home · Opportunities · Learn & Act · Community · My Impact · Profile; verified-only points and 4 reward tiers; header.png welcome cover. Old Play tab (riddle / sprint / pledge) removed.

### 2026-11-13
- **Landing:** ScrollTrail rebuilt (icons, % pill, comet head, shimmer, ripples, label peek, magnetic hover, reward confetti). Live-impact and pillar (MagicBento) cards get 3D edge tilt, glare, depth layers, Lucide icons instead of emoji. Submission Gallery dome blends into the wave background; opened photo fills the frame. Hero's first poster is today's **Teaching Drive** (`e0`) with an **Explore** page showing today's rural sessions.
- **Members:** member-only sign-in (students · locals · volunteers) with human check + Google; one-time onboarding (+50); new four-tab dashboard with riddle, quiz, math sprint, pledge, leaderboard, missions; profile **attendance QR** and **completion bar (+10)**.
- **Admin portal:** new separate app on **:5174** with its own login (main admin + face step; local admins by team). Main admin can manage local admins; attendance team gets a real QR scanner; event team submits hero poster updates for approval.
- Faculty/org dashboard removed from routes. `/admin`, `/local-admin`, `/faculty` on the member site redirect home.
- README: §12 Members, §13 Admin portal, §14 Security (**reCAPTCHA/Turnstile + rate limit for 20–30 sign-ups/min required**).

### 2026-11-11 (4)
- Fade Up extended to all landing sections (except gallery & footer), 2 s duration.

### 2026-11-11 (3)
- Community masthead decluttered: removed the cover banner with mic sticker and the search-bar background image.

### 2026-11-11 (2)
- **Hero:** VoyageSlider → `ui/FocusStackSlider` (stacked focus carousel from the reference recording), 5 s auto-slide, metallic-orange pause/play with countdown ring, no arrows.
- **Navigation:** "About Us" → **Our Story** (`/about`); **Why JAAGO?** now its own page (`/why-jaago`); `/gallery` now the new `GalleryPage`.
- **New pages:** `AboutPage` rebuilt as editorial Our Story; new cinematic `WhyJaagoPage`; new event-wise `GalleryPage`.
- **Landing:** Fade Up on Scroll for impact, missions and pledge-wall cards; background → `ui/ShaderWaves`.
- **Community:** cover banner + mic sticker in masthead, `header.png` (watermark removed) as search-bar cover and masthead photo, pop-art mic in Spaces.
- **Data:** `galleryData.ts` (shared gallery photos), `aboutContent.ts` (placeholders clearly flagged).
- **Assets:** `public/images/header.png`, `public/images/community/{jaago-voices-cover,spaces-mic}.webp`, `public/images/why-jaago/signup.webp`.

### 2026-11-11
- **Community Spotlight** now shows top-3 trending *discussions/ideas* (not user bios); shared data in `data/communityData.ts`.
- **Hero:** removed "Our Community" button; added rotating typewriter **curiosity line** under the CTA (Missions map / Hall of Fame / Community / Donate).
- **Pledge & Donate:** finish-line reward badge + 10-second quick pledge with instant "+10 reserved" state; section id `pledge-donate`.
- **ScrollTrail** journey rail added to landing.
- **Background:** new `OceanicDrift` (light tone) is the default below-hero background; `GradientWaves` kept as switchable option.
- **Active Missions** rebuilt with `ui/card-7` TravelCard (plain-CSS port) + `lib/utils.ts`.
- **Our live impact:** new 4-card copy (People / Planet / Community: Verified Hours / Action), Lucide icons, `DecodeNumber` effect.
- **Submission Gallery:** DriftWall → `ui/DomeGallery` with auto-rotate, parallax, scroll-zoom, captioned lightbox.
- **Community page** rebuilt as neo-brutalist Jaago Voices (spaces, polls with blinking alert, two-button filters, Create Post FAB).
- `index.html`: added Archivo Black font.
