# Migration report — Vite SPA → Next.js App Router

Date: 2026-11-20 · Branch: `enhanced` (no other branch was created, switched to or merged; nothing was committed or pushed).

## Original architecture

- The member site was a **Vite 8 + React 19 + TypeScript** single-page app.
  - Entry: `index.html` → `src/main.tsx` → `App.tsx` (react-router-dom 6 `BrowserRouter`).
  - Every route was client-rendered from one bundle: `dist/assets/index-*.js` at **1,058 kB (342 kB gzip)** and `index-*.css` at **525 kB (98.5 kB gzip)**, plus a lazily loaded 1,108 kB 3D logo chunk.
  - The HTML was an empty `<div id="root">`, the same for every URL.
- The admin portal is a separate Vite app (`admin/index.html` → `src/admin/main.tsx`).
- Deployment: static files to Cloudflare Pages.

## Final architecture

- **Next.js 16.4.6** (App Router, Turbopack) + React 19.3 + TypeScript 6. Static export to `out/`, still deployable to Cloudflare Pages.
- Public pages are pre-rendered HTML; member pages are client-only. Details are in `docs/ARCHITECTURE.md`.
- The admin portal remains on Vite, unchanged.

## TypeScript

All code stays `.ts`/`.tsx`. No file was converted to JavaScript. New code is TypeScript, except `scripts/serve-static.mjs`, a dependency-free Node script for local testing. Two typecheck configs:

- `tsconfig.next.json` is used by `next build`.
- `tsconfig.app.json` is the original strict config (`noUnusedLocals/Parameters`) and still checks all of `src/`.

`npm run typecheck` runs both.

## Files preserved (unchanged)

Everything not listed below. In particular:

- `src/data/**`, `src/member/**` (except the one line in `SquadDispatch.tsx` below), `src/context/**`, `src/admin/**`.
- Every other component and stylesheet, plus `src/main.tsx`, `src/App.tsx`, `index.html`, `vite.config.ts`, `vite.admin.config.ts`, `admin/index.html` and all of `public/images/`.

## Files modified

| File | Change |
|---|---|
| `package.json`, `package-lock.json` | `next@16.4.6` added (exact). Scripts: `dev`, `build` and `start` now use Next and the static server; `dev:spa`, `build:spa` and `preview:spa` keep the old Vite site; `typecheck` added; admin scripts unchanged. |
| `.gitignore` | `.next`, `out`, `next-env.d.ts`, `*.tsbuildinfo` |
| `.oxlintrc.json` | Ignore build output. The Vite-only `only-export-components` rule is off for `app/**` and `router-compat.tsx`, because Next requires `export const metadata` next to the page. |
| 12 × `src/pages/*.tsx` (Landing, Events, EventDetail, Community, About, WhyJaago, Legends, Gallery, Videos, Login, Onboarding, MemberDashboard) | `'use client';` added as the first line |
| `src/pages/EventsPage.tsx` | The clock is a hydration-safe external store (`null` until hydrated; countdown shows `--`); `?filter=` is applied after hydration |
| `src/pages/CommunityPage.tsx` | The `?post=` deep link also opens the post after hydration |
| `src/components/community/LiveFeed.tsx` | The online counter starts at a fixed value, then randomises after mount |
| `src/components/landing/JaagoInAction.tsx` | The Leaflet map loads with `lazyClient(..., { whenVisible: true })` |
| `src/components/landing/PublicNavbar.tsx` | Menu button: `aria-expanded`, `aria-controls`, a label, Escape and focus return; the drawer has `role="dialog"`; uses `lib/theme` |
| `src/components/ui/SunMoonThemeToggle.tsx`, `src/pages/AboutPage.tsx`, `src/pages/LandingPage.tsx`, `src/pages/MemberDashboard.tsx` | `useTheme` imported from `lib/theme` (hydration-safe) instead of `next-themes` |
| `src/components/ui/FocusStackSlider.tsx` | `fetchPriority="high"` on the front card (LCP) |
| `PledgeDonate.tsx`, `CTAFooter.tsx`, `DomeGallery.tsx`, `Bookshelf.tsx`, `SquadDispatch.tsx`, `WhatIsJaago.tsx` | `loading="lazy"` and/or `decoding="async"` on images |
| `src/pages/WhyJaagoPage.tsx` | Reveals play calmer (not off) under `prefers-reduced-motion` |
| `src/components/ui/ShaderWaves.tsx`, `ElectricBorder.tsx` | Parallel shader compile (no blocking compile); smaller pixel budget and 30 fps (ShaderWaves) on phones and touch screens |
| `src/pages/LandingPage.tsx` / `.css` | The wave background loads after idle and fades in; unused GradientWaves and OceanicDrift are no longer bundled |
| `src/components/landing/HeroSection.tsx`, `src/components/ui/HeroPosterGallery.css` | The hero photo wall mounts after idle and fades in |
| `src/components/landing/SubmissionGallery.tsx` | The dome gallery mounts when its section nears the viewport |
| `src/lib/clientOnly.tsx` | `whenIdle` option |
| CSS: `globals.css`, `PublicNavbar.css`, `CommunityPage.css`, `EventsPage.css`, `AboutPage.css`, `MemberDashboard.css`, `RandomLetterSwap.css`, `ImpactMap.css` | Responsive fixes (`docs/RESPONSIVE_AUDIT.md`), touch targets, the route skeleton and 404 styles, the map placeholder |
| Font family names in 9 stylesheets | `'Inter'` → `var(--font-inter, 'Inter')`, and likewise for Playfair Display and Archivo Black (next/font) |

## Files added

- `next.config.ts`, `tsconfig.next.json`
- `app/`:
  - `layout.tsx`, `providers.tsx`, `fonts.ts`, `site.ts`, `client-only.tsx`, `route-skeleton.tsx`, `not-found.tsx`, `sitemap.ts`, `robots.ts`
  - `page.tsx` for `/`, `events`, `events/[id]`, `missions`, `donate`, `community`, `about`, `why-jaago`, `legends`, `gallery`, `videos`, `dashboard`, `login`, `onboarding`, `admin`
- `pages/README.md` (empty `pages/` folder; see ARCHITECTURE.md)
- `src/lib/router-compat.tsx`, `src/lib/clientOnly.tsx`, `src/lib/theme.ts`
- `src/dev/DevicePreview.tsx` (development only)
- `public/_redirects` (Cloudflare Pages: `/admin/*`, `/local-admin/*`, `/faculty/*` → `/`)
- `scripts/serve-static.mjs` (`npm start`: serves `out/` like Cloudflare Pages)
- `docs/RESPONSIVE_AUDIT.md`, `docs/PERFORMANCE_AUDIT.md`, `docs/PERFORMANCE_REPORT.md`, `docs/ARCHITECTURE.md`, `docs/MIGRATION_REPORT.md`

## Dependencies

- **Added:** `next` 16.4.6. Its peers, React 19.3.1 and React DOM, were already installed.
- **Removed:** none. `vite` and `react-router-dom` are still needed by the admin portal and the legacy `dev:spa`.
- `npm install` reported audit advisories. As instructed, `npm audit fix` was **not** run.

## Routes migrated

| SPA route | Next.js route | Rendering |
|---|---|---|
| `/` | `app/page.tsx` | SSG |
| `/donate` | `app/donate/page.tsx` (canonical `/`) | SSG |
| `/events` | `app/events/page.tsx` | SSG |
| `/missions` | `app/missions/page.tsx` (canonical `/events`) | SSG |
| `/events/:id` | `app/events/[id]/page.tsx` | SSG, 9 ids |
| `/community` | `app/community/page.tsx` | SSG |
| `/about` · `/why-jaago` · `/legends` · `/gallery` · `/videos` | `app/<route>/page.tsx` | SSG |
| `/login` · `/onboarding` · `/dashboard` (+ `?tab=`) | `app/<route>/page.tsx` | static shell + client-only |
| `/dashboard/*` | (none) | The dashboard only ever used `?tab=`; sub-paths now 404. |
| `/admin/*` · `/local-admin/*` · `/faculty/*` | `public/_redirects` → `/` (plus `app/admin/page.tsx` for `/admin` in dev) | redirect |

All URLs are the same as before.

## Remaining limitations

1. **Relative sample dates:** static HTML carries the build day's sample event dates. A visit on a later day triggers a recoverable hydration re-render. Rebuild daily until real dates come from the backend.
2. **Page components are client components:** they're pre-rendered to HTML but still hydrate as a whole. Moving static sections into Server Components would cut JavaScript further but means splitting each page; that wasn't done to keep the code unchanged.
3. **No image optimisation server** (static export). The large drift-wall JPEGs should be re-encoded.
4. **CSP nonces need a server runtime.** Static export can use hashes or `'unsafe-inline'` only (see ARCHITECTURE.md).
5. **Dev-only console warning:** "Encountered a script tag while rendering React component" comes from next-themes' inline script under React 19 on client navigations. It doesn't appear in production and does nothing, because the script is `type="application/json"` on purpose.
6. **Missing asset:** `/videos/why-jaago-hero.mp4` was already missing before this work.
7. **The admin portal is still Vite.** Moving it to Next would be a separate project; it's behind a login and gains nothing from pre-rendering.
