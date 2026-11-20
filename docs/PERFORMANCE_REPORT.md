# Performance report — before and after

Date: 2026-11-20 · Machine: Windows 11 laptop, HeadlessChrome 157 · Lighthouse **13.6.0**.

All numbers below were measured on this machine; none are estimates.

- **Before** = `vite build` of commit `4bf1951` (the original SPA).
- **After** = `npm run build` (Next.js static export) of the working tree on `enhanced`.

Both builds were served the same way by `scripts/serve-static.mjs` on localhost, with gzip and an SPA fallback for the old build, and measured one after the other.

> Lighthouse throttles the network and CPU (mobile: slow 4G, 4× CPU slowdown; desktop preset: no CPU slowdown, fast network), but the server is still localhost. Use the numbers to compare before and after, not as field data. Real-user Core Web Vitals (CrUX) can only be collected after deployment.

## 1. Bundle analysis (production build)

### Before (Vite SPA): every route loads the same files

| File | Raw | Gzip |
|---|---|---|
| `index-*.js` | 1,058 kB | 342 kB |
| `index-*.css` | 525 kB | 98.5 kB |
| HTML (`<div id="root">` only) | 1.1 kB | 0.6 kB |
| `JaagoLogo3D-*.js` (lazy) | 1,108 kB | 302 kB |

### After (Next.js): initial JS and CSS per route (scripts and stylesheets in that route's HTML)

| Route | JS raw | JS gzip | CSS raw | CSS gzip | HTML gzip (real content) |
|---|---|---|---|---|---|
| `/` | 877 kB | 285 kB | 147 kB | 33 kB | 19 kB |
| `/events` | 665 kB | 208 kB | 64 kB | 15 kB | 10 kB |
| `/events/e1` | 628 kB | 196 kB | 37 kB | 9 kB | 5 kB |
| `/community` | 702 kB | 222 kB | 71 kB | 16 kB | 9 kB |
| `/about` | 662 kB | 208 kB | 56 kB | 13 kB | 9 kB |
| `/why-jaago` | 778 kB | 253 kB | 43 kB | 11 kB | 7 kB |
| `/legends` | 625 kB | 195 kB | 35 kB | 9 kB | 6 kB |
| `/gallery` | 646 kB | 202 kB | 43 kB | 10 kB | 7 kB |
| `/videos` | 627 kB | 196 kB | 38 kB | 9 kB | 5 kB |
| `/dashboard`, `/login`, `/onboarding` | 587 kB* | 182 kB* | 14 kB | 4 kB | 3 kB |

\* Framework, runtime and layout only. The page's own chunk (dashboard, login or onboarding) is fetched after the shell renders.

- About 182 kB gzip of every route is the shared React 19 + Next.js runtime + layout (next-themes, app context).
- The 3D logo chunk (`three`), Leaflet and the member pages are separate chunks, loaded only when needed.
- **CSS per route fell from 98.5 kB to 4–35 kB gzip**: only that page's stylesheets load.
- **JS per public route fell from 342 kB to 195–285 kB gzip.** The landing page carries GSAP + ScrollTrigger and Framer Motion; its WebGL background, hero photo wall and dome gallery load as separate chunks after idle or on scroll.

## 2. Lighthouse

Medians of 2 runs per cell for the final build. "Mobile" is Lighthouse's default mobile run (Moto G Power, slow 4G, 4× CPU, simulated throttling); "desktop" is `--preset=desktop`. Before → **after**.

| Route | Form | Performance | FCP (s) | LCP (s) | TBT (ms) | CLS | Speed Index (s) | Accessibility | Best practices | SEO |
|---|---|---|---|---|---|---|---|---|---|---|
| `/` | mobile | 30 → **54** | 3.73 → **1.37** | 8.23 → **6.93** | 2352 → **901** | 0.032 → **0.027** | 13.01 → **3.75** | 77 → 85 | 100 → 100 | 83 → 100 |
| `/` | desktop | 46 → **60** | 1.19 → **0.42** | 2.70 → **2.61** | 826 → **451** | 0.013 → **0.001** | 5.51 → **2.76** | 83 → 82 | 100 → 100 | 83 → 100 |
| `/events` | mobile | 36 → **58** | 4.27 → **1.06** | 8.34 → **7.86** | 1402 → **671** | 0.001 → **0.000** | 7.00 → **3.61** | 97 → 100 | 100 → 100 | 83 → 100 |
| `/events` | desktop | 80 → **86** | 1.01 → **0.25** | 1.91 → **2.07** | 147 → **137** | 0.014 → **0.000** | 2.68 → **1.34** | 95 → 95 | 100 → 100 | 83 → 100 |
| `/community` | mobile | 51 → **100** | 4.05 → **1.06** | 7.52 → **1.06** | 534 → **28** | 0.002 → **0.001** | 4.93 → **1.95** | 92 → 96 | 100 → 100 | 83 → 100 |
| `/community` | desktop | 84 → **96** | 1.00 → **0.26** | 2.08 → **1.39** | 93 → **2** | 0.004 → **0.001** | 1.97 → **0.68** | 91 → 91 | 100 → 100 | 83 → 100 |
| `/about` | mobile | 36 → **91** | 4.16 → **0.93** | 12.93 → **0.93** | 1578 → **340** | 0.000 → **0.000** | 5.66 → **3.51** | 91 → 96 | 100 → 100 | 83 → 100 |
| `/about` | desktop | 64 → **92** | 1.13 → **0.25** | 2.74 → **1.70** | 216 → **69** | 0.188 → **0.000** | 1.91 → **1.10** | 91 → 91 | 100 → 100 | 83 → 96 |

**Home page start-up, step by step:** mobile, median of 3 performance-only runs each.

| Build | Performance | LCP (s) | TBT (ms) |
|---|---|---|---|
| Old Vite SPA | 30 | 8.23 | 2,352 |
| First Next.js build | 44 | 7.00 | 3,875 |
| + hero photo wall after idle, dome gallery near viewport | 43 | 7.53 | 3,608 |
| + wave background after idle; phone pixel budget and 30 fps | 47 | 5.71 | 3,389 |
| + parallel shader compile in ShaderWaves | 45 | 7.19 | 2,502 |
| + parallel shader compile in ElectricBorder (**final**) | **65** | **5.52** | **502** |

The full-suite table above (2 runs, all categories) shows 901 ms TBT for the same final build. Lighthouse varies run to run on this machine (mobile LCP moved by ±1 s between identical builds), so read both figures as "about 0.5–0.9 s, down from 2.4 s".

How the runs were done:

- A CPU profile of the home page under 4× slowdown found the cause of the high TBT. React hydration was only about 0.4 s; the two WebGL effects (ShaderWaves and ElectricBorder) compiled their shaders synchronously, which took 1.4 s and 0.8 s of main thread (docs/ARCHITECTURE.md, "WebGL backgrounds and effects").
- An A/B with per-section `<Suspense>` boundaries made no difference (mobile TBT 3.88 s without, 3.99 s with), so they weren't kept.
- One About desktop run scored SEO 92: `robots.txt` didn't load in that run. It passed in the other run and serves correctly (checked with curl).

### Reading the table

- **FCP** improved everywhere: 3.7–4.3 s → 0.9–1.4 s on mobile, and about 1.1 s → 0.25–0.42 s on desktop. Text now arrives in the HTML.
- **SEO** went from 83 to 100 on every public page: per-page title, description and canonical URL.
- **Community and Our Story** are now fast on mobile:
  - Community: 51 → 100 Performance, LCP 7.5 s → 1.1 s.
  - About: 36 → 91 Performance, LCP 12.9 s → 0.9 s.
- **Home:**
  - Mobile 30 → 54–65 Performance; TBT 2.35 s → 0.5–0.9 s; Speed Index 13.0 s → 3.8 s.
  - Desktop 46 → 60 Performance; TBT 826 → 451 ms.
- **Events:** mobile 36 → 58 Performance and TBT halved; desktop 80 → 86.
- **CLS** is at or below 0.027 everywhere. About desktop went from 0.188 to 0, because the fonts no longer swap in late.
- **Accessibility** is mostly unchanged (77 → 85 on home mobile). The audits still failing on the home page are `color-contrast`, `heading-order`, `aria-prohibited-attr`, `aria-required-children` and `target-size` (tiles in the decorative dome gallery). They come from the existing design and weren't changed here.

## 3. Core Web Vitals targets

| Metric | Target | Status (lab, after) |
|---|---|---|
| LCP | ≤ 2.5 s | **Desktop:** met on `/community` (1.39 s) and `/about` (1.70 s); borderline on `/events` (2.07 s, met) and `/` (2.61 s, just over). **Mobile (simulated slow 4G + 4× CPU):** met on `/community` (1.06 s) and `/about` (0.93 s); **not met** on `/` (5.5–6.9 s) and `/events` (7.9 s). |
| INP | ≤ 200 ms | Not measurable in a lab run. Total Blocking Time is the lab proxy (table above). |
| CLS | ≤ 0.1 | **Met on every measured route** (0.000–0.027) |

## 4. What changed the numbers

- **Pre-rendered HTML** makes FCP much earlier everywhere, and Lighthouse SEO goes from 83 to 100: the real text, per-page `<title>`, description and canonical URL are in the HTML.
- **Per-route code and CSS** mean much less to download, parse and run on every page except the landing page.
- **Self-hosted fonts** (`next/font`) remove the Google Fonts round-trips; the unused Bodoni Moda is gone.
- **Leaflet** loads only when the map scrolls near.
- **WebGL:**
  - ShaderWaves and ElectricBorder compile their shaders in parallel (no blocking compile).
  - On phones they draw fewer pixels, and ShaderWaves runs at 30 fps.
  - The landing wave background starts after idle.
  - The hero photo wall loads after idle; the dome gallery loads when near.
- **Hero image priority:** the slider's front card has `fetchPriority="high"`, and below-the-fold images are `loading="lazy"`.
- **Prefetch files** are copied to the names the client requests (`scripts/flatten-segments.mjs`). Without this, every link prefetch 404'd on a static host.

## Screenshots

Production build, headless Chrome (Puppeteer), saved in `docs/screenshots/`: `home`, `events`, `community` and `dashboard` (signed-in demo member), each at **375, 768 and 1440 px**. The script also measured `scrollWidth − clientWidth` on every shot: **0 px** (no sideways scroll) in all 12.

## 5. Remaining performance issues

1. **Mobile LCP on `/` and `/events`** (simulated 5.5–7.9 s; Lighthouse's own unthrottled traces show these elements painting within about 0.5–0.9 s).
   - The LCP elements are the right ones: the hero slider's front photo (`fetchPriority="high"`) and the Events hero photo.
   - The simulated time is dominated by the remaining start-up script (GSAP, Framer Motion, React) on a 4× slower CPU.
   - Next steps:
     1. Turn the static text sections into Server Components to cut hydration.
     2. Serve the Events hero photo smaller on phones.
2. **Headless Lighthouse has no GPU**, so WebGL costs are larger here than on real phones. The opposite caveat applies to low-end phones. Field data after deployment (CrUX or a RUM script) is the real check.
3. **Large photos.** The eight drift-wall JPEGs are 280–810 kB each. Re-encode them to WebP at 1200 px wide. Static export has no image optimiser.
4. **Shared runtime.** About 182 kB gzip of React + Next is on every route. That's normal for Next.js 16; moving more sections to Server Components is the way to reduce JavaScript further.
5. **Not measured:**
   - Real-device field data (CrUX, INP): it needs a deployed site.
   - iOS Safari.
   - The member dashboard under Lighthouse: it needs a signed-in browser profile. The bundle table covers it.
