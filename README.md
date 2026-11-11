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
├── README.md                     ← this file
├── ARCHITECTURE_a.md             ← original long-form product spec
├── soa-jaago/                    ← ★ THE APP (edit this copy only)
│   ├── index.html                ← fonts: Inter, Archivo Black, Bodoni Moda, Playfair Display
│   ├── package.json              ← Vite + React 19 + TypeScript
│   ├── public/images/            ← drift-wall/ (gallery photos), helix/, kinetic/, footer/, jaago-logo.jpg
│   ├── docs/                     ← PHASE1_IMPLEMENTATION_CHECKLIST.md
│   └── src/                      ← see §3
│
├── domegallery.source/           ← source kit for DomeGallery (React Bits JS-CSS fallback)
├── JAAGO_Active_Missions_Wobble_Kit/, JAAGO_Community_Spotlight_Kit/,
│   JAAGO_DriftWall_ReactBits_Kit/, JAAGO_Submission_Gallery_Coverflow/,
│   jaago_hero_effects_prompt_pack/, JAAGO_Landing_Text_Animations_Kit/,
│   our_impact_design_package_GSAP_draggable_updated/, trophy-leaderboard-antigravity-kit/,
│   helix-gallery-kit/, kinetic-image-grid/, jaago-radial-progress/, JAAGOINACTION/,
│   JaagoSOSMarquee.source/       ← design/source kits (reference only, not imported at runtime)
├── *.source.txt                  ← raw sources for ElectricBorder, GradientWaves, MagicBento, PillNav, VoyageSlider
└── *.png                         ← page mock-ups (landing 1–3, dashboards, login, admin)
```

> ⚠️ There is also a sibling `D:\SA jaago\soa-jaago`. **The working copy is
> `D:\SA jaago\SOA_JAAGOO\soa-jaago`.**

---

## 2. Stack

| Layer | Choice | Notes |
|---|---|---|
| Build | **Vite 8** + `@vitejs/plugin-react` | `npm run dev` → http://localhost:5173 |
| UI | **React 19**, **TypeScript ~6**, react-router-dom 6 | strict-ish tsconfig (`noUnusedLocals/Parameters`) |
| Styling | **Plain modular CSS** (one `.css` per component) + `src/styles/globals.css` tokens | **No Tailwind / shadcn** — shadcn-style components are ported to plain CSS (see §6) |
| Motion | GSAP 3 (+ScrollTrigger, TextPlugin), Framer Motion, CSS keyframes | |
| 3D / WebGL | OGL + raw WebGL shaders | GradientWaves, OceanicDrift |
| Charts / maps | Recharts, Leaflet + react-leaflet | JaagoInAction, dashboards |
| Icons | lucide-react | |
| Lint | oxlint | `npm run lint` |
| Target backend | Supabase Pro (Postgres + Auth + Storage + Realtime + Edge Functions), Cloudflare Pages + Turnstile, Resend | currently **mock data** in `src/data/` |

---

## 3. `soa-jaago/src` structure

```
src/
├── main.tsx · App.tsx            ← router (see §4) + AppProvider
├── context/AppContext.tsx        ← language, events, demo auth/role state
├── data/
│   ├── mockData.ts               ← members, events, missions, legends, pledges, map markers, stats…
│   ├── communityData.ts          ← Jaago Voices: discussions, spaces, polls, updates, people, guidelines
│   ├── galleryData.ts            ← 79 gallery photos + groupGalleryByEvent() (✎ set `event` per photo)
│   └── aboutContent.ts           ← Our Story / Why JAAGO copy — ✎ PLACEHOLDERS for history, team, partners, milestones, hero video
│   └── initiatives.ts
├── hooks/useWobbleCardEnter.ts   ← GSAP elastic "wobble" entrance on scroll
├── lib/utils.ts                  ← cn() className joiner (shadcn-style helper, no deps)
├── styles/globals.css            ← design tokens (colors, radii, shadows), .btn/.card/.badge utilities
├── pages/                        ← one page per route (+ .css)
└── components/
    ├── landing/                  ← landing-page sections (§5)
    ├── community/                ← Jaago Voices widgets (§7)
    ├── ui/                       ← reusable visual primitives (§6)
    ├── layout/DashboardLayout    ← dashboard shell
    └── admin/ auth/ common/ dashboard/ faculty/ localadmin/   ← (reserved)
```

---

## 4. Routes (`App.tsx`)

| Path | Page | Who |
|---|---|---|
| `/` , `/donate` | `LandingPage` | public |
| `/login`, `/onboarding` | `LoginPage`, `OnboardingPage` | Google OAuth + Turnstile (planned) |
| `/dashboard/*` | `MemberDashboard` | member |
| `/faculty/*` | `FacultyDashboard` | teacher / org |
| `/local-admin/*` | `LocalAdminDashboard` | local-admin (QR attendance) |
| `/admin/*` | `AdminDashboard` | main-admin |
| `/events`, `/missions`, `/events/:id` | `EventsPage`, `EventDetailPage` | public |
| `/community` | `CommunityPage` (Jaago Voices) — supports `?post=<id>` deep links | public |
| `/gallery` | `GalleryPage` — full Submission Gallery, event-wise | public |
| `/about` | `AboutPage` — **Our Story** (editorial) | public |
| `/why-jaago` | `WhyJaagoPage` — **Why JAAGO?** (cinematic) | public |
| `/legends` | `LegendsPage` | public |

---

## 5. Landing page (`pages/LandingPage.tsx`) — top to bottom

| # | Section | Component | Anchor id | Key elements / effects |
|---|---|---|---|---|
| bg | Fixed background below hero | `ui/ShaderWaves` *(default)*, `ui/OceanicDrift` or `ui/GradientWaves` | — | switch with `LANDING_BACKGROUND` in `LandingPage.tsx`. ShaderWaves = 21st.dev "Waves" at 30 % speed, drift 0.4, white → sky → blue with dark blue only at the bottom |
| — | Journey rail (desktop ≥1100px) | `landing/ScrollTrail` | — | right-edge progress rail; 7 stops; last stop = 🎁 +10 reward; hover labels; click to jump |
| 0 | Navbar | `landing/PublicNavbar` (+`ui/PillNav`) | — | language switch, events dropdown, login |
| 0 | SOS strip | `landing/SOSMarquee` | — | Realtime-driven emergency marquee |
| 1 | Hero | `landing/HeroSection` | — | typewriter headline synced to **`ui/FocusStackSlider`** (stacked focus carousel: sharp centre poster, blurred/faded neighbours; 5 s auto-slide; no arrows — click side poster / swipe / ←→; **metallic-orange round pause button** with countdown ring), `ui/ElectricBorder` event card, `ui/HeroPosterGallery` strip, primary CTA + rotating curiosity line (white halo for legibility) |
| 2 | Our live impact | `landing/CompactOurImpact` | `live-impact` | 4 Magic-Bento cards (People / Planet / Community / Action), cursor spotlight, click ripple, **`ui/DecodeNumber` 0.5 s decode** on scroll-in & hover |
| 3 | JAAGO in Action | `landing/JaagoInAction` | `impact-map` | `ui/ImpactMap` (Leaflet), growth chart (Recharts), `ui/MagicBento` KPIs |
| 4 | Community Spotlight | `landing/CommunitySpotlight` | `community` | **top 3 trending Jaago Voices discussions (last 7 days by upvotes)** — neo-brutal idea cards, upvote / replies / share, deep-links to `/community?post=id` |
| 5 | Active Missions | `landing/ActiveMissions` | `missions` | **`ui/card-7` TravelCard** per mission — image zoom, details slide up, volunteers stat + progress + "Join Mission" revealed on hover (always shown on touch); GSAP wobble entrance |
| 6 | Hall of Fame | `landing/HallOfFame` | `hall-of-fame` | top legends, yearly reset Aug 1 |
| 7 | Submission Gallery | `landing/SubmissionGallery` | `gallery` | **`ui/DomeGallery`** using the 79 `public/images/drift-wall/` photos |
| 8 | Pledge Wall & Donate | `landing/PledgeDonate` | `pledge-donate` | **finish-line reward badge** ("First Step: 10-second pledge → +10"), quick-pledge picker → claimed state (stored in `localStorage.jaago_pending_pledge` until login), in-kind donation tiles, QR pickup card |
| 9 | CTA + footer | `landing/CTAFooter` | — | |

Heading reveal: `LandingPage` splits section headings into words and slides them in with GSAP ScrollTrigger (`[data-word-slide]` + listed selectors).

**Fade Up on Scroll** (in `LandingPage.tsx`, components untouched): every landing section **except Submission Gallery and the CTA/footer** — impact header + cards, JAAGO in Action heading/tabs/panels, Community Spotlight heading + cards, Active Missions header (+ cards when the wobble is skipped), Hall of Fame header/podium/table, pledge badge + both pledge/donate panels — fades in and rises 40 px over **2 s** (`power3.out`, `start: "top 80%"`, 0.15 s stagger per row).

All anchored sections get `scroll-margin-top: 88px` (LandingPage.css) so jumps land below the navbar.

---

## 6. Reusable UI primitives (`components/ui`)

| Component | What it is | Notable props |
|---|---|---|
| `card-7.tsx` (`TravelCard`) | Plain-CSS port of the 21st.dev/shadcn **card-7** | original API (`imageUrl, imageAlt, logo, title, location, overview, price, pricePeriod, onBookNow`) + `badge, currency, ctaLabel, progress, accent` |
| `DomeGallery.tsx` | React Bits DomeGallery (from `/domegallery.source`) ported to TS | drag ↔ rotate, drag ↕ tilt, inertia settle, **continuous left→right auto-rotate** (`autoRotateSpeed`), **cursor parallax** (`parallaxStrength`), **scroll-zoom after clicking in** (`zoomOnScroll`, `minZoom`, `maxZoom`), lightbox with caption + ✕/Esc/scrim close |
| `OceanicDrift.tsx` | Slow foggy ocean gradient (WebGL fbm shader + SVG grain) | `tone: 'light' \| 'deep'`, `speed`, `opacity`, `grain`, `resolution` (renders at 50 % res, ~30 fps) |
| `DecodeNumber.tsx` | Stat "decrypt" effect (digits scramble then lock left→right) | `value`, `duration` (500 ms), `replayKey` |
| `FocusStackSlider.tsx` | Hero poster carousel (replaces VoyageSlider) | controlled `activeIndex/onSlideChange`, `interval` (5000) |
| `ShaderWaves.tsx` | 21st.dev Shader Builder "Waves" (WebGL, zero deps) | `speed` (×export, 0.3), `drift` (0.4), `colors` (bottom→top), `vignette`, `grain` |
| `GradientWaves.tsx` | 3D WebGL wave field (OGL) | older landing background option |
| `VoyageSlider.tsx` | 3D tilt poster slider | *no longer used (replaced by FocusStackSlider)* |
| `ElectricBorder.tsx` | animated electric border wrapper | |
| `HeroPosterGallery.tsx` | infinite poster strip at hero bottom | |
| `ImpactMap.tsx` | Leaflet Bhubaneswar map | |
| `MagicBento.tsx` | spotlight bento grid | |
| `PillNav.tsx` | animated pill navigation | |
| `DriftWall.tsx` | 3D drifting photo wall | *no longer used on landing (replaced by DomeGallery)* |
| `KineticImageGrid`, `helix-gallery`, `ReactHelixGallery` | alternate gallery effects | |

**Why `components/ui`?** It mirrors the shadcn convention: low-level, page-agnostic building blocks live in
`components/ui`, page sections in `components/<area>`. Components copied from shadcn/21st.dev
registries expect this path, so keeping it makes future copy-paste integrations drop straight in.

**Tailwind / shadcn note:** this project intentionally uses plain CSS. Components from shadcn-style
registries (which use Tailwind classes, `@/lib/utils`, `@/components/ui/button`) must be **ported**
to CSS like `card-7` was. If you ever want native shadcn instead:
`npm i -D tailwindcss @tailwindcss/vite` → add the plugin to `vite.config.ts` → `@import "tailwindcss";`
in `src/index.css` → add `"paths": { "@/*": ["./src/*"] }` to `tsconfig.app.json` + a matching Vite
`resolve.alias` → `npx shadcn@latest init`.

---

## 7. Jaago Voices — Community page (`pages/CommunityPage.tsx`)

Neo-brutalist theme (thick ink borders, hard offset shadows, flat yellow/purple/blue fills,
diagonal stripes, halftone). All styles in `pages/CommunityPage.css` under `.nb-voices`.

| Area | Element |
|---|---|
| Masthead | tilted **JAAGO VOICES** logo block, tagline, plain white search (filters posts live), halftone photo (`public/images/header.png` — watermark removed by trimming the bottom text strip). Cover banner + search-bar image were removed as too cluttered (`jaago-voices-cover.webp` kept in public/ but unused) |
| Left sidebar | Home · JAAGO Spaces · People Directory · Saved · My Drafts (n) · Idea of the Week · Community Guidelines · Poll — **Poll shows a smoothly blinking red alert while a LIVE poll is unvoted; stops after voting** (`localStorage.jaago_poll_votes`) |
| Home | Official Updates (collapsible) → **JAAGO Spaces — LIVE NOW** card (pop-art mic art `spaces-mic.webp`) (pulsing LIVE badge, sound rings, live listener count, emoji reactions that float up, Raise Hand, Join/Leave) → **Community Discussions** |
| Discussion filters | exactly **two dropdown buttons**: **Sort** (Trending / Latest / Popular / Most Viewed) and **Theme** (All + 8 pillars) |
| Post row | ▲/▼ votes, type + theme flairs, ✓ RESOLVED, author/org/badge/time, expandable body + reply box, Save / Share / Report, views |
| Right rail (≥1240px) | live **Community Poll** card |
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

Point economy & tiers, roles, moderation rules and anti-cheat are specified in the project brief / `ARCHITECTURE_a.md`.

---

## 11. Conventions

- One component = `Name.tsx` + `Name.css` next to it; class prefixes per component (`nb-`, `jv-spot-`, `travel-card__`, `pd-`, `sg-`, `hero-`…).
- Animations: always provide a `prefers-reduced-motion` path. Exceptions (by product decision): DomeGallery auto-rotate (half speed), OceanicDrift (40 % speed), DecodeNumber (0.5 s, no movement), landing Fade Up, Our Story / Why JAAGO reveals.
- Unverified organisational facts (history, team, partners, milestones, statistics) must stay in `data/aboutContent.ts` with `placeholder: true` until confirmed.
- Images used by galleries live under `public/images/*` and are referenced by absolute path.
- No raw DB writes from the client once Supabase is wired; everything through RLS-protected tables / Edge Functions.

---

## Changelog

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
