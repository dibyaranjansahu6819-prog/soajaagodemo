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
| Target backend | **Django + DRF in `backend/`** (see `CLAUDE.md` and `ARCHITECTURE.md`). The Supabase/Edge Function plan in the spec and §10 below is superseded; Cloudflare Pages/Turnstile and Resend may still be used for hosting, the admin captcha and email | currently **mock data** in `src/data/` |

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
│   ├── memberImpact.ts           ← pillars, contributions, semester badges, commitments, skill bites
│   ├── communityAccess.ts        ← Voices access rules, daily limits, reports, vouch chain
│   ├── gameBoard.ts              ← Learn & Act game leaderboard (equal points, once a day)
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
Access UI lives in `components/community/VoicesGate.tsx`: `VoicesDisclaimer`, `VoicesAccessPanel`, `ReportDialog`.

### 7.1 Who can read, post and reply

Jaago Voices is an **open discussion board on topics and events for the SOA JAAGO club** — not a chat app.

| Who | Read | Report | Post / reply |
|---|---|---|---|
| Visitor (public `/community`, signed out or not) | ✓ | — | — |
| Signed-in member who isn't an SOA student | ✓ | ✓ | — |
| SOA student, steps not finished | ✓ | ✓ | — |
| **Trusted** SOA student | ✓ | ✓ | ✓ 3 posts + 20 replies a day |
| Admin | ✓ | ✓ | ✓ 10 posts + 100 replies a day |

The public `/community` page is always read-only. Posting and replying happen only inside the member dashboard.

**Who sees the disclaimer:** only signed-in SOA student members who open Voices in the member dashboard and could post or reply under these rules. Visitors and the public `/community` page never see it; they can only read. Signed-in members who aren't SOA students don't see it either; they can read and report.

**To become trusted (all of these):**
1. **Disclaimer accepted.** It is shown the first time an eligible member opens Voices. The member ticks three boxes: the Community Guidelines (harmful activity can be penalised), the Privacy Policy, and *"my posts, replies and vouches are recorded against my JAAGO ID"*.
2. **Profile has a valid SOA registration number** (10 digits), a phone number and a profile photo, and the member is a student of an SOA college.
3. **At least 2 offline JAAGO activities.** Two of the same kind count. The main organiser scans the QR on the member's profile at the venue; it takes a few minutes and the activity appears on the profile as verified.
4. **A vouch from a trusted member.**

Until then a member can read and report, and the panel at the top of Voices shows which steps are left. In the demo, *"Demo: simulate a vouch"* stands in for a real vouch.

### 7.2 The vouch chain

- **At launch, only the main admin can make people trusted.** They enter the founding bearers by JAAGO ID (`TRUSTED_SEED` in `member/communityAccess.ts`).
- **After that, only trusted members can vouch** for new ones, from **Profile → Get someone verified**. They give the new member's JAAGO ID, their SOA registration number and how they know them.
- Before vouching, the voucher sees this disclaimer: *"You are vouching on your own responsibility. Your JAAGO ID is saved with this vouch. If this member is found guilty of harmful activity, the JAAGO team will contact you as the person who gave them access."* They must tick the box to vouch.
- Every vouch is stored as `voucher → member`, so the chain always leads back to the main admin.
- **In the worst case** we hold the record of who did the harm (their JAAGO ID, SOA registration number and phone number) **and who gave them access**. That makes it easy to trace the person and contact the JAAGO bearer who vouched for them.

### 7.3 Limits and reports

- **Daily limits:** members get 3 posts and 20 replies; admins get 10 posts and 100 replies. Limits reset at local midnight.
- **Report** is available on both posts and replies. A member can report each item once and must pick a reason: harmful or hateful, harassment, misinformation, spam, or personal details shared.
- Reported items go to the **admin report queue**. The admin portal opens it from *Voices moderation*. **The most-reported items appear first**, with the newest breaking ties. Each row shows the author and who vouched for them. *Remove & mute* takes the item down, mutes the author and flags the voucher to be contacted.

### 7.4 Why Groups were removed

Groups (Creative Crew, Green Odisha, …) turned Voices into a set of side chat rooms. They:

- needed moderators for every group;
- split discussions across many places;
- invited one-to-one chatting that has nothing to do with JAAGO topics or events;
- doubled the moderation and management effort for a small core team.

Discussions are now one feed, filtered by **Theme** (the 8 pillars). Team coordination happens in each squad's WhatsApp group, which the squad lead shares after a member claims a spot.

### 7.5 Backend logic (production)

The browser copy in `member/communityAccess.ts` only shapes the UI. **Every rule must be enforced on the server.**

| Table | Key columns | Rule |
|---|---|---|
| `profiles` | `id`, `jaago_id`, `reg_no` (unique, 10 digits), `mobile`, `avatar`, `college`, `semester` | `reg_no` and `mobile` are readable only by the owner and admins (RLS) |
| `activity_checkins` | `member_id`, `event_id`, `scanned_by`, `at` | inserted only by the organiser's scan (Edge Function) |
| `trust` | `member_id` (PK), `vouched_by`, `at`, `note` | insert allowed only if `vouched_by` is itself trusted, or is the main admin |
| `voice_disclaimers` | `member_id`, `accepted_at`, `version` | required before any post or reply |
| `voice_posts` / `voice_replies` | `author_id`, `body`, `created_at`, `hidden` | insert policy: author is trusted, has ≥2 check-ins, accepted the disclaimer, and is under today's limit |
| `voice_usage` | `member_id`, `day`, `posts`, `replies` | incremented in the same transaction as the insert; 3/20, or 10/100 for admins |
| `voice_reports` | `target_type`, `target_id`, `reporter_id`, `reason`, `at` | unique (`target`, `reporter`); queue = `GROUP BY target ORDER BY count(*) DESC, max(at) DESC` |
| `moderation_log` | `action`, `target`, `admin_id`, `voucher_contacted` | append-only |

Posts are also screened by AI moderation (Perspective API or Gemini Flash) before they go live. An item with many reports can be auto-hidden until an admin reviews it.

The demo admin queue is sample data (`AI_FLAGGED_POSTS` in `data/mockData.ts`). The admin portal runs on a different origin from the site, so it cannot read the site's `localStorage` reports; in production both read the `voice_reports` table.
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

> This table is the original Supabase plan, kept for the mock-to-table mapping. The real endpoints are the Django ones listed in `ARCHITECTURE.md` §3 (public content under `/api/v1/public/`, members' under `/api/v1/member/`, admin under `/api/v1/admin/`). Several mock files below now have an endpoint: `initiatives.ts`, `MAP_MARKERS`, `VOLUNTEER_GROWTH`, `aboutContent.ts`, `fieldData.ts`, `TODAY_TEACHING_LOG`.

| Mock (`src/data`) | Supabase target |
|---|---|
| `EVENTS`, `MISSIONS` | `events`, `missions` (+ RLS) |
| `LEGENDS`, `DEMO_MEMBERS` | `profiles` (semester, semester badge, events attended) |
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
2. **Returning member** → straight to `/dashboard`. **First sign-in** → `/onboarding` (asked once): member type (Student / Local resident / Volunteer), name, age, profession, mobile, and college + branch + **current semester** (students) or area (others). Saves the profile and opens `/dashboard?welcome=1`. Students add their **SOA registration number** on the Profile tab; Jaago Voices needs it.
3. Profile is stored by `member/memberAuth.ts` (`localStorage.jaago_member_profile`, session `jaago_member_session`) — swap for Supabase `profiles` (RLS: own row only).

**Member dashboard v3** — a community participation & volunteering platform (not a game). Shell `pages/MemberDashboard.tsx` + `MemberDashboard.css` (`mdx-` / `mdp-`), tabs in `src/member/dashboard/`, shared context type `DashCtx` in `member/dashboard/shared.tsx`. Polish effects (sliding tab ink, scroll reveal, card spotlight, top-bar depth) in `member/dashboard/fx.ts`; counters via `CountUp.tsx`. The top bar carries the theme toggle.

| Tab | Contents |
|---|---|
| **Home** | welcome banner (header.png cover) with the **semester badge** and **events attended**, **Member card** shortcut, a profile nudge you can dismiss, the **"Are you ready?"** band with the eyes button, the **Impact mandala** (`PillarMandala`: each petal is one pillar and fills with its count of verified activities; hover or tap a petal for activities, hours and the next drive), mission cards (minimal until hovered) and the field dispatch, the mission pass and the Live Wire |
| **Learn & Act** | tiles with streaks and ⓘ benefits (daily quiz, riddle, math sprint, memory match, skill bites, Field Library, take action), then **Did you know?**, then the **game leaderboard** |
| **Community** | Jaago Voices embedded, with the access panel (§7.1) |
| **My Impact** | semester badge and events attended, the badge reel (`PickerDrum`), verified stats, contribution timeline, how verification works, rewards & recognition |
| **Profile** (avatar) | **member card** with attendance QR, completion bar, details (semester, SOA registration number), causes, skills, **Get someone verified** (§7.2), settings, sign out |

### 12.1 No JAAGO score

The member dashboard no longer has a JAAGO score, a points ledger or a score leaderboard. It shows **what was verified**: events attended (QR-scanned by the organiser), hours, donations and skill work. The Hall of Fame on the landing page is now an honour wall of portrait cards, with no ranked podium.

### 12.2 Semester badges (one every 6 months)

`badgeFor(profile)` in `member/memberImpact.ts`:

- There are **8 badges, one per semester**, so 4 years of study earn 8 badges: Seedling, Sprout, Sapling, Pathfinder, Torchbearer, Changemaker, Mentor and JAAGO Legend.
- A student **starts on the badge of the semester they entered** at sign-up (for example, semester 3 → Sapling).
- They move up **one badge every 6 months** after joining, capped at badge 8.
- Older profiles without a semester use their year: year *n* → semester 2*n* − 1. Non-students start at badge 1.
- The medal, reel and reward cards look the same as before; only the rule behind them changed. Certificates unlock with the badge.

### 12.2a Semester event goal

The welcome card and My Impact show events attended against a goal for the member's current semester. The goal is `eventGoal()` in `member/memberImpact.ts`:

- The goal is **2.5 events per semester** (about 5 a year), so the target is 2.5 × the current semester.
- A new member who joins in semester 3 is measured against 7.5 events (shown as 8). If they have attended 3 events, the bar shows **40%**.
- The bar and its percentage label follow this goal, capped at 100%. The line under the bar still shows how many months are left until the next semester badge.

### 12.3 Game leaderboard (Learn & Act)

`member/gameBoard.ts` + `member/dashboard/GameLeaderboard.tsx`. The layout follows Trophy's LeaderboardCard (from `trophy-leaderboard-antigravity-kit`): a title, the date window, a podium and a rankings list, and a run selector. It is built in the project's plain CSS, so no shadcn or Tailwind was added.

- **Only four games count:** Daily Quiz, Riddle of the Day, Math Sprint and Memory Match. Field Library, Skill Bites and Take Action never give leaderboard points.
- **Every game is worth the same: 10 points,** for the **first finish of each game each day**.
  - Replays, extra Math Sprint runs and extra Memory Match levels on the same day add nothing.
  - Memory Match counts **one level a day**.
  - The most anyone can earn is 40 points a day, so nobody can farm points.
- Boards run **Monday–Sunday**, with *This week* and *Last week*.
- The card shows the **top 3 on a podium**, then your row with the members just above and below you, and how far you are behind #3.
- It shows the **last fetched** ranking with its time. **Update** (top-right) fetches a fresh ranking.
- Production: one row per (member, game, day) with a unique constraint, ranked on the server.

### 12.4 Mission cards

By default a squad card shows only the mission title, the squad roster (with the "+ YOU" slot), the mobilisation bar and one button: **Claim spot** or **Join waitlist**. Hovering or focusing the card shows the full briefing: objective, meet-up, gear, role picker and the flip to the dossier. On touch screens a **Details** button does the same. The old "Awakens … petal (+pts)" chip was removed.

### 12.5 Sub-heading colour

Sub-headings that sit directly on the moving sand-wave background (page and section sub-headings outside cards) are **cobalt blue** (`#1d3fae`; `#9db8ff` in dark mode), so they stay readable over light and dark bands. Sub-headings inside cards keep their muted ink.

**Rewards** — certificates and medals come with the semester badges (§12.2). Every contribution starts as **pending** and is recorded only once a coordinator verifies it. In the demo, a dashed **"Demo: verify"** button stands in for the local admin or coordinator.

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

Admin session: `localStorage.jaago_admin_session`; local admin list: `jaago_local_admins` (demo). **Production:** Supabase Auth email+password, role/team from an `admin_users` table (RLS), reCAPTCHA token verified server-side (set `VITE_RECAPTCHA_SITE_KEY`; without it a demo check box is shown); never ship passwords in the bundle. Attendance scans call an Edge Function that checks the event is live, the member exists, prevents duplicates and records the verified activity.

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

### 2026-11-17
- **Jaago Voices:**
  - Groups removed (§7.4).
  - Read-only for visitors. Posting and replying are for trusted SOA JAAGO club members: 3 posts and 20 replies a day, or 10 and 100 for admins.
  - New first-visit disclaimer with three boxes to tick, including the privacy policy.
  - Members need an SOA registration number, phone and photo, plus 2 QR-verified offline activities.
  - New vouch chain that only trusted members can extend.
  - Report on replies as well as posts; the admin queue shows the most-reported first.
- **Members:**
  - JAAGO score removed; the welcome card shows events attended against the semester goal (2.5 events per semester).
  - Badges now come one per semester (8 over 4 years).
  - The mandala counts activities instead of points.
  - Mission cards are minimal until hovered.
  - Cobalt sub-headings on the background.
- **Learn & Act:** the leaderboard link is gone. The order is now games → Did you know? → game leaderboard, with equal points once a day and an Update button.
- **Landing:** Hall of Fame podium removed (the honour wall stays). The hero chip no longer quotes a score.

### 2026-11-25 (3) — local testing helper for Jaago Voices
- `DEV_AUTO_UNLOCK_VOICES=true` (backend `.env`, local only): when a member signs in or finishes onboarding, the server gives them the two QR-verified activities (at two `[Dev test]` events, recorded through the real `record_activity`) and a trusted vouch from the main admin (`apps/community/dev_unlock.py`). Needs `DEBUG` and a main admin (set `MAIN_ADMIN_EMAIL` in `.env` and sign in once, or `manage.py ensure_main_admin`). Production refuses to start with it on. The disclaimer and the profile photo stay the member's own steps.

### 2026-11-25 (2) — Map & impact screen
- New `admin/MapManager.tsx` (main admin → Content → Map & impact): map pins (initiatives) with a click-on-the-map location picker (Leaflet + OpenStreetMap), theme filter chips (pillars), extra located markers, and the monthly growth numbers. Backend endpoints already existed (`admin/initiatives`, `pillars`, `map-markers`, `growth`); the public map reads them within a minute.

### 2026-11-25 — photo uploads instead of photo links in the admin site
- New `admin/PhotoPicker.tsx`: missions, events, honour-wall legends and the submission gallery now take an uploaded photo (JPG/PNG/WebP, up to 5 MB, with a preview) instead of a pasted link. Still a link: the field manual cover (the backend has no upload for it) and YouTube video links.

### 2026-11-23 (4) — Learn & Act content editor
- New screen `admin/LearningContentManager.tsx` (quiz questions, riddles, skill bites, field manuals, learning paths: add, edit, hide, delete). In the main admin under Content → Learn & Act content, and in the event-team local admin under Learn & Act → Learning content. Backend: `admin/learning/*` now allows `IsMainAdmin | IsEventAdmin` (attendance team and members still refused); writes are audited; members see changes within 60 s.

### 2026-11-23 (3) — registration number is letters and digits
- The SOA registration number is no longer 10 digits: any letters and digits (stored in upper case, up to the 64-character column). Changed in onboarding, the Vouch card, the profile checklist and everywhere on the server (model, constraint — migration `accounts.0010` — onboarding and vouch validation, Voices rules, directory search). Existing 10-digit numbers are unchanged. It still cannot be edited after onboarding.

### 2026-11-28 — admin sign-in by e-mailed one-time password (demo accounts removed)
- **No fixed admin password.** `AdminLogin.tsx` asks for the admin's email (+ captcha); the server e-mails a random 10-character password that works once and expires in 10 minutes (`ADMIN_CODE_MINUTES`); the admin types it to sign in. Backend: `apps/accounts/admin_otp.py`, `POST auth/admin/code/request/` and `auth/admin/code/verify/`. Only a keyed hash is stored, 5 wrong tries cancel the code, 5 requests an hour per account, one generic answer for every e-mail (no enumeration), everything audited, wrong guesses never lock the account.
- **Demo accounts deleted** from the frontend (`adminAuth.ts`, `AdminLogin.tsx`) and the backend (`seed_dev_admins` removed). `manage.py retire_demo_admins --yes` disables the old ones left in a development database.
- **Main admin from `.env`:** `MAIN_ADMIN_EMAIL` (+ `MAIN_ADMIN_NAME`). The account (no password) is created the first time that e-mail asks to sign in, only while no active main admin exists. Other commands: `ensure_main_admin`, `create_admin`, and the emergency `issue_admin_code <email>` (prints a one-time password in the terminal; audited).
- **E-mail:** SMTP settings in `.env` (`EMAIL_HOST`, `EMAIL_PORT`, `EMAIL_HOST_USER`, `EMAIL_HOST_PASSWORD`, `DEFAULT_FROM_EMAIL`). With `EMAIL_HOST` empty the e-mails are printed in the backend's terminal. Production refuses to start without `EMAIL_HOST`, with `ADMIN_PASSWORD_LOGIN_ENABLED=true`, or with a non-https `ADMIN_PORTAL_URL`.
- **Changing the sign-in e-mail (safe):** Settings → *My sign-in email*. A code goes to the NEW address; once confirmed, the OLD address gets a warning with a cancel link and the change waits `ADMIN_EMAIL_CHANGE_HOURS` (24) before taking over, then every session is signed out. The link opens `/cancel-email-change` in the admin portal. Applied lazily at the next sign-in request (or `manage.py apply_admin_email_changes`).
- **Local admins** are created with no password; the old password sign-in (`auth/admin/login/`, `change-password/`) answers 404 unless `ADMIN_PASSWORD_LOGIN_ENABLED=true` (tests only).

### 2026-11-23 (2) — admin portal connected (demo sign-in kept)
- **Sign-in:** unchanged screen. After the demo check, `admin/adminApi.ts` signs in to `auth/admin/login/` with the same email and password (accounts from `manage.py seed_dev_admins`, DEBUG only; local captcha bypass). The API session is restored from the admin refresh cookie on reload.
- **Main admin panels** (`admin/panels.tsx`, `MainOverview`, `LocalAdminManager`, `TrustManager`, `VideoLibraryManager`): overview, verification queue, poster requests, Voices report queue, events (set live), missions, SOS control + responders, donations, members, trust chain, local admins, polls & official updates (new), video library, honour wall + annual reset, analytics, settings — all real reads and audited writes.
- **Local admins:** attendance scanner calls `attendance/scan/` (rotating code) and `attendance/manual/` (reasoned override), log from `attendance/today/`; the event team sends posters to `posters/` and sees their requests.
- **Submission gallery:** new admin screen (`admin/GalleryPanel.tsx`, sidebar → Content) to upload photos (≤ 5 MB) or paste a link, with title, category, year, event and caption; each photo has a **Where should it show?** option — both, landing dome only, or the /gallery page (View Submission Gallery) only — which can be changed later per photo (backend: `GalleryItem.placement`, migration `content.0005`).
- **Left on demo/defaults:** the admin screens for learning content, About/Why copy, pledge cards, stats, skill requests, campaigns and map data (the endpoints exist; no screens yet).

### 2026-11-23 — frontend connected to the backend (member site and public pages; the admin portal is untouched)
- **API layer:** `src/lib/api.ts` (base URL from `NEXT_PUBLIC_API_URL`, access token in memory, refresh cookie + CSRF, one retry on 401, `ApiError`), `src/lib/useApi.ts` (cached `useApi`), `src/lib/publicData.ts` (hooks for every `public/*` endpoint). Copy `.env.local.example` to `.env.local`.
- **Sign-in:** real Google Identity Services + Turnstile / reCAPTCHA (`ui/GoogleSignInButton`, `ui/MemberCaptcha`); `member/memberAuth.ts` is now the API session (`useSession`, `signInWithGoogle`, `completeOnboarding`, `updateProfile`, `uploadAvatar`, `signOut`). Onboarding asks for the registration number the server requires for every member type.
- **Dashboard:** `member/memberHub.ts` (impact, contributions, commitments, donations, skill offers, pledges + actions), `member/useMemberQr.ts` (rotating 15-second attendance QR computed on the phone), `member/learningStore.ts` + `learningContent.ts` (Learn & Act progress and content on the server), `member/gameBoard.ts` (server leaderboard, `game-complete/`), `member/certificates.ts`, `member/fieldHooks.ts`.
- **Jaago Voices:** `member/voices.ts` (feed, thread, votes, saves, drafts, polls, reports, disclaimer, vouching); access levels, limits and the unlock checklist come from `community/access/`.
- **Public pages:** events, event detail (+ registration), missions, gallery, legends, videos, pledge wall (likes, take-a-pledge), impact map, growth chart, stats, About / Why copy (`public/site-content/`, `aboutContent.ts` stays as the default text).
- **Removed:** the hard-coded member mock data (`memberImpact` seeds, `fieldData` briefs, quiz/riddle banks, sample manuals) and every member `jaago_*` localStorage key except two UI conveniences (dismissed profile reminder). No points or "+N" text anywhere on the member site.
- **Gaps (backend has no member-facing endpoint yet):** browsing open campaigns, the community "commitments" slots list, Hall-of-Fame honour wall portraits beyond the legends list.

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
