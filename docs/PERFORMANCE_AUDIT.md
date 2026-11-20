# Performance audit — before the Next.js migration

Date: 2026-11-20 · Branch: `enhanced` at `4bf1951` (the original Vite build was rebuilt from that commit for the baseline).

## Original architecture

| Area | What it was |
|---|---|
| Framework | Vite 8 SPA, React 19.3, react-router-dom 6, TypeScript 6 |
| Rendering | 100% client-side. Every URL returned the same 1.1 kB `index.html` with an empty `<div id="root">`; the page appeared only after the JS bundle downloaded and ran. |
| Routing | All 13 routes imported eagerly in `App.tsx`, so one bundle held every page, including the member dashboard. |
| Data | Sample data in `src/data/*.ts`; member state in `localStorage`. No API calls. |
| Styling | Plain CSS per component. All stylesheets were concatenated into one file for every route. |
| Fonts | Google Fonts `<link>`: Archivo Black, **Bodoni Moda (unused)**, Inter (400–900), Playfair Display (normal + italic). Render-blocking, third-party. |
| Animation | GSAP 3 + ScrollTrigger + TextPlugin, Framer Motion, CSS keyframes. WebGL: OGL shaders (ShaderWaves, GradientWaves, OceanicDrift), three.js with @react-three/fiber (3D logo). |
| Heavy libraries | three/@react-three (~1.1 MB, already lazy), Leaflet + react-leaflet, framer-motion, gsap, ogl, recharts, lucide-react |
| Images | 152 files, 22 MB in `public/images`. 71 WebP, 81 JPEG; the largest drift-wall JPEGs are 280–810 kB. Most `<img>` tags were plain, with some `loading="lazy"`. |
| Hosting | Cloudflare Pages (static) |

## Measured baseline (production build)

`vite build` of commit `4bf1951`:

| Asset | Raw | Gzip |
|---|---|---|
| `index-*.js` (every route) | 1,058 kB | 342 kB |
| `index-*.css` (every route) | 525 kB | 98.5 kB |
| `JaagoLogo3D-*.js` (lazy, Events page only) | 1,108 kB | 302 kB |
| `index.html` | 1.1 kB | 0.6 kB |

Lighthouse results for the baseline are in `docs/PERFORMANCE_REPORT.md`.

## Bottlenecks found

1. **One bundle for everything.** A visitor reading Our Story downloaded the whole member dashboard, Jaago Voices, the games and the admin-adjacent code: 342 kB of JS and 98.5 kB of CSS, gzipped.
2. **Empty HTML.** Nothing could paint until the JS ran (bad FCP/LCP on slow phones). Search engines and link previews saw no content, and every URL shared one title and description.
3. **Render-blocking third-party fonts,** including a family (Bodoni Moda) no style used.
4. **Leaflet loaded on first paint** even though the impact map is far below the fold. It also accesses `window` at import, which rules out pre-rendering.
5. **No image prioritisation:** the hero slider's front image had no `fetchpriority`. Several below-the-fold images (pledges, footer, dome gallery, bookshelf, mission photos) had no `loading="lazy"`.
6. **Hydration hazards** (relevant only once pages are pre-rendered):
   - theme-dependent inline styles;
   - `Date.now()` in initial state (countdowns);
   - `Math.random()` in initial state (Voices online counter);
   - query strings read in `useState` initialisers.
7. **Mobile overflow bugs** forced sideways scrolling, which is also a performance and usability problem on phones (`docs/RESPONSIVE_AUDIT.md`).
8. Not a bottleneck, but checked:
   - GSAP blocks all use `gsap.context()` with `revert()` or `kill()` cleanup.
   - Why JAAGO lacked a reduced-motion check.
   - No repeated or polling network requests (there's no backend).

## Optimisation strategy

| # | Decision | Reason |
|---|---|---|
| 1 | Migrate to **Next.js App Router** with one route file per page | Per-route code splitting; per-page metadata; pre-rendered HTML |
| 2 | **Static export (SSG)** for all public pages; client-only rendering for dashboard, login and onboarding | No route needs request-time data. Member pages depend on browser storage. Keeps Cloudflare Pages static hosting. |
| 3 | Keep the page components and adapt the router (`router-compat.tsx`) | Preserves existing code and behaviour; avoids a rewrite |
| 4 | `next/font` self-hosting; drop Bodoni Moda | Removes the third-party, render-blocking font CSS and an unused family |
| 5 | `lazyClient()` for Leaflet (load when near the viewport) | Takes Leaflet off first load; makes pre-rendering possible |
| 6 | Hydration-safe theme hook, clock and counters | Pre-rendered HTML must match the first client render |
| 7 | `fetchPriority="high"` on the LCP image; `loading="lazy"` below the fold | LCP and bandwidth |
| 8 | Keep memoisation as is | No profiling evidence of render cost; frontend-doctor says profile first |
| 9 | Not done (documented): Server Component splitting of pages, re-encoding of large JPEGs, `next/image` (needs a runtime) | Large or risky changes, or blocked by static hosting |
