# Architecture — SOA JAAGO member site (Next.js App Router)

The member site (`soa-jaago/`) is a **Next.js 16 App Router** app in TypeScript, exported as static files. The admin portal is a **separate Vite app** in the same folder (`npm run dev:admin` / `build:admin`); it is unchanged.

```
soa-jaago/
├── app/                         ← Next.js routes (App Router)
│   ├── layout.tsx               ← <html>, metadata, viewport, fonts, /theme-init.js   (Server Component)
│   ├── providers.tsx            ← next-themes · AppProvider · scroll-to-top · demo badge · dev preview   ('use client')
│   ├── fonts.ts                 ← next/font: Inter, Playfair Display, Archivo Black (self-hosted)
│   ├── site.ts                  ← SITE_URL, public route list
│   ├── page.tsx                 ← /                         (SSG)
│   ├── events/page.tsx          ← /events                   (SSG)
│   ├── events/[id]/page.tsx     ← /events/:id               (SSG, generateStaticParams)
│   ├── community, about, why-jaago, legends, gallery, videos, missions, donate   (SSG)
│   ├── dashboard, login, onboarding  ← static shell + client-only page (client-only.tsx)
│   ├── admin/page.tsx           ← redirects home (admins use the admin portal)
│   ├── client-only.tsx          ← next/dynamic(ssr:false) wrappers for member-only pages
│   ├── route-skeleton.tsx       ← loading skeleton for those pages
│   ├── not-found.tsx            ← 404 → out/404.html
│   ├── sitemap.ts · robots.ts   ← /sitemap.xml · /robots.txt (static)
├── pages/README.md              ← intentionally empty folder (see "Why is there an empty pages/")
├── src/                         ← the existing app code, unchanged in structure
│   ├── pages/*.tsx              ← page components ('use client'), used by both app/ and the old Vite entry
│   ├── components/ · member/ · data/ · context/ · hooks/ · styles/
│   ├── lib/router-compat.tsx    ← react-router-dom API on top of next/navigation (Next build only)
│   ├── lib/clientOnly.tsx       ← lazyClient(): browser-only, visible-on-demand widgets
│   ├── lib/theme.ts             ← hydration-safe useTheme()
│   ├── dev/DevicePreview.tsx    ← development-only device preview switcher
│   ├── main.tsx · App.tsx       ← old Vite SPA entry (kept: `npm run dev:spa`)
│   └── admin/                   ← admin portal (Vite)
├── public/                      ← images, theme-init.js, _redirects (Cloudflare Pages)
├── scripts/serve-static.mjs     ← local server that behaves like Cloudflare Pages (npm start)
├── next.config.ts · tsconfig.next.json
└── vite.config.ts · vite.admin.config.ts · tsconfig.app.json   ← Vite (admin + legacy SPA)
```

## Rendering strategy

There is **no server data source yet**. All data is in `src/data/*.ts` (sample data) or in the visitor's own browser storage (member session, profile, Voices usage). That decides the rendering for each route:

| Route | Rendering | Why |
|---|---|---|
| `/`, `/events`, `/community`, `/about`, `/why-jaago`, `/legends`, `/gallery`, `/videos`, `/missions`, `/donate` | **Static (SSG)**: full HTML at build time, hydrated in the browser | Public content that is the same for every visitor. Search engines and link previews get the real text, titles and descriptions. |
| `/events/[id]` | **SSG with `generateStaticParams`**: one HTML file per event (and per mission id the landing links to). `dynamicParams = false`. | Same content for everyone; per-event title, description and Open Graph image. |
| `/dashboard`, `/login`, `/onboarding` | **Static shell + client-only page** (`next/dynamic`, `ssr: false`), with a skeleton while the chunk loads | Content comes from the member's browser storage. Pre-rendering would show the wrong data and cause hydration mismatches. They're also `noindex`. |
| `/sitemap.xml`, `/robots.txt` | Static | |

**Dynamic SSR (per request) and revalidation are not used**, because no route needs request-time data. Every route is static, so the build is `output: 'export'`: plain files in `out/` that deploy to Cloudflare Pages as before, with no server runtime.

**When the Supabase backend arrives:**

- Public lists that change, such as events, the honour wall and Voices posts, should become Server Components that fetch on the server with `export const revalidate = 300` (ISR).
- The member dashboard should stay client-rendered and read through Supabase with RLS. Never cache it publicly.
- Remove `output: 'export'` and deploy with a runtime: Cloudflare via OpenNext, Vercel, or Node.
- `next/image` optimisation then works too.

## Server and Client Components

- **Server Components:**
  - `app/layout.tsx`, every `app/**/page.tsx`, `route-skeleton.tsx`, `not-found.tsx`, `sitemap.ts`, `robots.ts`.
  - They hold metadata, `generateStaticParams` and the HTML shell, and ship no JavaScript of their own.
- **Client Components:**
  - The page components in `src/pages/` carry `'use client'`. They're interactive throughout: GSAP, pointer effects, theme switching, local state, browser storage. Splitting them into server and client halves would mean rewriting them, which this migration avoids on purpose.
  - The server/client boundary sits at the page component. Every page is still **rendered to HTML on the server at build time**; `'use client'` means "also hydrate in the browser", not "render only in the browser".
- **Smaller client islands:** `providers.tsx`, `client-only.tsx` and `src/dev/DevicePreview.tsx`.

## Routing: `react-router-dom` → Next.js

The page components import `Link`, `useNavigate`, `useLocation`, `useParams` and `useSearchParams` from `react-router-dom`. Under Next.js that import is aliased (in `next.config.ts` `turbopack.resolveAlias` and in `tsconfig.next.json` `paths`) to **`src/lib/router-compat.tsx`**. That file implements the same API with `next/link` and `next/navigation`, so the pages keep their code unchanged:

- `Link` renders `next/link`: a real `<a href>` with prefetching.
- `useNavigate()` calls `router.push` or `router.replace`; `navigate(-1)` calls `router.back()`.
- `useSearchParams()` reads `location.search` through `useSyncExternalStore`. On the server and during hydration the query is empty, then the real value arrives. Next's own `useSearchParams()` would have forced every page that reads the query (Events, Community, the dashboard) to give up static HTML.
- `useParams()` comes from `next/navigation`.

The Vite admin portal still uses the real `react-router-dom`; the alias exists only in the Next build.

### Why is there an empty `pages/`?

Next.js looks for `pages/` at the project root and then in `src/pages/`. Without a root `pages/`, it treats `src/pages/` (the page components) as Pages Router routes and refuses to build alongside `app/`. The empty root folder, which holds only a README, prevents that.

## Lazy loading and code splitting

- **Per route:** each `app/**/page.tsx` is its own entry, so a visitor downloads only that page's code. The old SPA downloaded every page in one 1 MB bundle.
- **Member pages:** `next/dynamic` with `ssr: false`. The dashboard's code is fetched only on `/dashboard`.
- **Browser-only widgets** use `lazyClient()` from `src/lib/clientOnly.tsx` (`whenVisible`: load near the viewport; `whenIdle`: load after the page is idle):
  - It renders a placeholder of the same size on the server and during hydration, so there's no layout shift.
  - It loads the widget's chunk in the browser, and with `whenVisible` only when it comes within 600 px of the viewport.
  - Used for the Leaflet impact map (`JaagoInAction`). Leaflet touches `window` when imported, so it can't be pre-rendered.
- **Already lazy:** the 3D JAAGO logo (`three` and `@react-three/*`, about 1.1 MB) is `React.lazy` in the Events page, so it stays a separate on-demand chunk.

## WebGL backgrounds and effects

The landing page profile showed that most start-up main-thread time went to two WebGL effects, not React. In a 4× CPU-throttled profile, the ShaderWaves background spent 1.4 s compiling its shader in one block and the hero card's ElectricBorder 0.8 s. Changes:

- **Parallel shader compile:** `ShaderWaves.tsx` and `ElectricBorder.tsx` start compiling, then poll `KHR_parallel_shader_compile`'s `COMPLETION_STATUS_KHR` once per frame and run their existing setup when the program is ready. The browser compiles in the background and the page stays responsive. Without the extension, setup runs immediately as before.
- **Phones and touch screens** (`max-width: 900px` or `pointer: coarse`): ShaderWaves draws into a 0.6-megapixel buffer instead of 2 megapixels and animates at 30 fps. ElectricBorder uses a third of its pixel budget. Both are soft, blurred effects, so the upscaling isn't visible.
- **The landing wave background** mounts once the browser is idle after load (`lazyClient(..., { whenIdle: true })`) and fades in. Only the selected background's code is downloaded; the unused GradientWaves and OceanicDrift no longer ship.
- **Decorations deferred:**
  - The hero's perspective photo wall (aria-hidden, about 420 elements and 200 photos) mounts when idle and fades in.
  - The dome gallery (about 520 elements) mounts when its section nears the viewport.
  - Both containers keep their size, so nothing shifts. The `#gallery` section, its heading and the GSAP reveal targets are always present.

## Images

- `output: 'export'` has no image-optimisation server, so `images.unoptimized: true`. The site keeps its own `<img>` tags; the images are already WebP or JPEG.
- **LCP image:** the hero slider's front card gets `fetchPriority="high"` and `decoding="sync"`; the cards beside it load eagerly and the rest lazily.
- **Below the fold:** pledge cards, the footer, the dome gallery, the bookshelf and mission photos now use `loading="lazy" decoding="async"`.
- **Recommended later:** re-encode the eight 280–810 kB drift-wall JPEGs to WebP at 1200 px. Once there's a runtime, switch hero and cards to `next/image`.

## Fonts

- `app/fonts.ts` uses `next/font/google`. The fonts are downloaded at build time and served from the site, with `display: swap` and size-adjusted fallbacks to avoid layout shift.
- There's no request to Google Fonts and no render-blocking stylesheet.
- The CSS keeps its family names behind variables, e.g. `font-family: var(--font-inter, 'Inter')`, so the Vite admin build (which still links Google Fonts) works unchanged.
- **Bodoni Moda was removed:** it was loaded on every page but no style used it.

## Theme (next-themes) and hydration

- `/theme-init.js` (same-origin, blocking, in `<head>`) sets `html.dark` or `html.light` before first paint, as before. `<html suppressHydrationWarning>` covers that class.
- Components that pick inline colours from the theme (navbar pill, theme toggle, landing waves, About) use `useTheme()` from **`src/lib/theme.ts`**. It reports the theme only after hydration, so the pre-rendered HTML and the first browser render agree.

## Clock and random values

- The Events page clock (`useNow`) is `null` until hydration. Countdowns show `--` in the static HTML, then tick.
- The Voices "online" counter starts from a fixed number, then drifts.
- Both changes avoid hydration mismatches between build-time and visit-time values.
- **Limitation:** the sample event dates are relative to *today* (`dayLabel()` in `mockData.ts`), so static HTML built on one day shows that day's dates. When the visit is on a later day, React re-renders the page in the browser and logs a recoverable hydration warning in the console. Rebuild daily (a Cloudflare Pages deploy hook) while sample data is used. Real event dates from the backend remove the issue.

## GSAP and animation

- Every GSAP block runs in `useEffect` inside `gsap.context()` and reverts on unmount, or kills its tweens. Client navigation between routes therefore doesn't leave ScrollTriggers behind.
- Reduced motion: as the README conventions say, the Landing, Our Story and **Why JAAGO** reveals still play under `prefers-reduced-motion`, just calmer. On Why JAAGO that means about a third of the travel, quicker fades and a lighter hero parallax; the word-by-word light-up and the principle fills are unchanged.
- Effects the user explicitly asked for (the letter swap, tilt) still play under reduced motion, but calmer, as before.

## Development-only device preview

- `src/dev/DevicePreview.tsx` is imported by `app/providers.tsx` only when `process.env.NODE_ENV === 'development'`. That's a build-time constant, so the production build removes the import. `out/` was searched for its strings and contains none.
- It's a small dark tab **docked to the right edge, vertically centred**, so it never covers a navbar or account button. It has three buttons: Monitor (opens the size menu), Tablet (768) and Mobile (390).
- It opens the current URL in a same-origin `<iframe>` at the exact size (1440 × 900, 768 × 1024, 390 × 844, 375 × 667, 320 × 640, with a landscape toggle), so real media queries apply.
- Inside the iframe it renders nothing (`window.self !== window.top`), so it never nests. Escape closes it.
- Real visitors never see it. Their phones get the mobile layout from the viewport meta and CSS.

## Security notes

- Unchanged: no secrets in client code, theme script is same-origin, the admin portal is separate.
- The admin redirects `/admin/*`, `/local-admin/*` and `/faculty/*` → `/` now live in `public/_redirects` for Cloudflare Pages.
- **CSP:** Next.js static export adds small inline scripts (the React Server Components payload). A strict CSP therefore needs `'unsafe-inline'` for `script-src`, or hashes. Per-request **nonces need a server runtime** (middleware), which a static export doesn't have. If a nonce-based CSP is required, deploy with a runtime and add `middleware.ts`.
