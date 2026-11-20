# Responsive audit — SOA JAAGO member site

Date: 2026-11-20 · Branch: `enhanced` · Rule set: [frontend-doctor](https://github.com/MikelMartinC/frontend-doctor) (`SKILL.md`, `references/responsive.md`, `accessibility.md`, `component-patterns.md`, `performance.md`, `design-review.md`; a copy is in `.claude/skills/frontend-doctor/`, which is git-ignored).

## How the audit was done

The site was already designed mobile-aware (bottom tab bar in the dashboard, a menu drawer on the landing navbar, many `@media` blocks). The audit looked for what still breaks rather than redesigning working layouts.

1. **Horizontal overflow.** Every route was loaded in a same-origin iframe at **320, 375, 430, 600, 700, 768, 1024 and 1280 px**. The script measured `scrollWidth` against `clientWidth`, then actually tried to scroll sideways with `window.scrollTo(600, 0)`. It then walked the DOM to the element causing it: it hid children one at a time until the overflow disappeared.
2. **Touch targets.** It counted every `button`, `a[href]` and `input` under 40 px in either dimension at 375 px.
3. **Visual pass.** Screenshots at 320, 375 and 1440 px of the landing page, Events, Community and the dashboard.
4. **Keyboard and screen-reader checks** for the phone menu: `aria-expanded`, Escape, focus return.

Routes covered: `/`, `/events`, `/events/e1`, `/community`, `/about`, `/why-jaago`, `/legends`, `/gallery`, `/videos`, `/login`, `/onboarding`, and `/dashboard` with the Home, Learn, Impact, Community and Profile tabs (signed in as a demo member).

## Problems found

| # | Severity | Where | Problem | Cause |
|---|---|---|---|---|
| 1 | **Blocker** | Jaago Voices `/community` (≤ 900 px) | The page was **846 px wide on phones**; the whole feed scrolled sideways. | The single-column grid used `1fr`, whose minimum is the content's min-width (the horizontal tab strip). Grid items had no `min-width: 0`. |
| 2 | **Blocker** | Dashboard Home (≤ 430 px) | The page was 675 px wide at 375 px and could be dragged sideways. | Two causes. **(a)** `RandomLetterSwap`'s screen-reader label is `position: absolute` with no positioned parent, so it escaped the scrollable sub-nav. **(b)** The mission card grid used `minmax(330px, 1fr)`, wider than a 320 px screen. |
| 3 | High | Dashboard header (761–1080 px) | The tab nav, brand and account buttons overflowed by 46 px on tablets. | Five tabs at desktop padding plus brand text in one row. |
| 4 | High | Dashboard welcome card (320 px) | Blurred decorative orbs leaked 40 px past the card. | `transform-style: preserve-3d` (for the tilt) lets Chrome ignore the card's `overflow: hidden`. |
| 5 | High | Public navbar (≤ 420 px and 561–680 px) | The menu button was pushed off-screen at 320 px and at 600 px. | Search, Events, theme toggle, Login and the menu button didn't fit beside the brand. |
| 6 | High | Events filter bar (320 px) | Overflowed by 33 px. | Four tab buttons with fixed padding. |
| 7 | Medium | Our Story (375–768 px) | 2–11 px sideways scroll. | The scroll-zoomed photo (`scale(1.12)`) wasn't clipped by its frame. |
| 8 | Medium | Events hero (600 px) | 7 px overflow. | Parallax photo and canvas extend past the hero. |
| 9 | Medium | Phone menu | The menu button had no `aria-expanded`, Escape did nothing, and focus was lost on close. | Missing disclosure semantics. |
| 10 | Medium | Touch targets (all public pages) | Footer links were 16 px tall. Gallery arrows were 32 px, like buttons 25 px, the navbar search 38 px, "view all" links about 20 px, and map zoom 30 px. | Desktop-sized controls. |
| 11 | Medium | Dashboard bottom tab bar | The fixed **Demo Mode** badge covered the "My Impact" and "Profile" tabs. | The badge was fixed bottom-right on every screen size. |
| 12 | Low | Auto-fill grids (Events, Community, dashboard) | `minmax(240–330px, 1fr)` would overflow on a container narrower than the minimum. | Fixed minimum in `minmax()`. |
| 13 | Low | Why JAAGO | The GSAP scroll choreography didn't soften for `prefers-reduced-motion`. | No check. |

Already fine (no change needed): the landing page layout, Login, Onboarding, Legends, Videos, Gallery grid, the dashboard's Learn, Impact and Profile tabs, the dashboard's phone bottom tab bar, and the landing drawer menu (it existed but needed the fixes in #9).

## Changes made

| # | File | Fix |
|---|---|---|
| 1 | `src/pages/CommunityPage.css` | `grid-template-columns: minmax(0, 1fr)` and `min-width: 0` on `.nb-side` and `.nb-main` below 900 px. |
| 2a | `src/components/ui/RandomLetterSwap.css` | `.rls { position: relative }` keeps the screen-reader label inside its button. This fixes every place the letter swap is used. |
| 2b, 12 | `MemberDashboard.css`, `EventsPage.css`, `CommunityPage.css` | `minmax(min(Npx, 100%), 1fr)` for every auto-fill/auto-fit grid with a minimum of 240 px or more. |
| 3 | `src/pages/MemberDashboard.css` | 761–1080 px: hide the brand and "Site" words and tighten the tab padding. |
| 4 | `src/pages/MemberDashboard.css` | On touch screens and ≤ 760 px (no pointer tilt there), the welcome card is `transform-style: flat`. |
| 5, 9 | `PublicNavbar.css`, `PublicNavbar.tsx` | Icon-only Events and Login below 680 px. Below 480 px both live only in the drawer (they were already there). The menu button is 44 × 44 with `aria-expanded`, `aria-controls` and an "Open site menu"/"Close site menu" label, distinct from the section-level pill nav's own menu button. Escape closes the drawer and returns focus. The drawer has `role="dialog"`. |
| 6, 8 | `src/pages/EventsPage.css` | The filter bar scrolls inside itself below 420 px. `.ev5-hero { overflow-x: clip }`. |
| 7 | `src/pages/AboutPage.css` | `.os-doc-photo { overflow: hidden }`. |
| 10 | `src/styles/globals.css` | Under `(pointer: coarse), (max-width: 760px)`: 44 px minimum tap areas for footer links, gallery arrows, like buttons, "view all" links, the navbar search and Leaflet zoom buttons. Desktop looks unchanged. |
| 11 | `src/styles/globals.css` | ≤ 760 px: the demo badge becomes a small tag that ignores taps, bottom-left just above the dashboard tab bar. |
| — | `src/pages/MemberDashboard.css` | Bottom tab buttons have a 48 px minimum height, and the main area pads for the bar plus the safe area. |
| 13 | `WhyJaagoPage.tsx` | Under reduced motion the reveals still play, but calmer: about a third of the travel, quicker fades and a lighter parallax. That follows the README rule that the Why JAAGO reveals are a deliberate exception. An earlier version of this change switched them off entirely; that was reverted. |
| — | `app/layout.tsx` | `viewport` metadata: `width=device-width, initial-scale=1, viewport-fit=cover`, plus a light/dark `theme-color`. Real phones get the mobile layout from CSS alone; there is no JavaScript "mobile mode". |

Design, colours, fonts and desktop layouts are unchanged: every fix is scoped to a narrow width, touch screens, or an overflow bug.

## Results after the fixes

The same overflow script was run after the fixes, on the Vite dev build and again on the Next.js dev build.

| Width | Routes with sideways scroll before | After |
|---|---|---|
| 320 px | `/community`, `/dashboard`, `/events`, `/about`, `/gallery`, `/legends`, `/videos`, `/events/e1` (navbar) | **none** |
| 375 px | `/community`, `/dashboard`, `/about` | **none** |
| 430 px | `/about` (navbar) | **none** |
| 600 px | `/community`, `/events` (navbar) | **none** |
| 768 px | `/community`, `/about`, the dashboard header on every tab | **none** |
| 1024 / 1280 px | none | none |

Other checks:

- **Phone menu** (375 px): opens; `aria-expanded="true"`; lists Home, Community, Our Story, Why JAAGO?, Events and Login. Escape closes it and focus returns to the menu button. A link navigates client-side with the right title and scroll position.
- **200% zoom**: at 1440 px this is the same as a 720 px viewport, which is covered by the 700 and 768 px runs above.
- **Landscape phone** (844 × 390): the public navbar is 60–70 px tall; the dashboard header is sticky with the bottom tab bar at 56 px. Content remains reachable.
- **Not verified on real devices**: everything above was checked in Chromium (the in-app browser and headless Chrome). iOS Safari, which handles `overflow-x` on `<body>` differently, was not available.

## Remaining (not fixed, by design or out of scope)

- About 50 landing-page `item__image` tiles in the 3D dome gallery are under 40 px wide at the edges of the dome. They're decorative perspective tiles; the centre tiles are full size.
- Hover-only reveals on the mission cards already have a **Details** button for touch (added earlier).
- `/videos/why-jaago-hero.mp4` is missing from `public/` (it was missing before this work). The Why JAAGO hero shows its fallback.
