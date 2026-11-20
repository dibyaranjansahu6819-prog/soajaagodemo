import type { NextConfig } from 'next';
import { fileURLToPath } from 'node:url';

// SOA JAAGO member site — Next.js App Router.
//
// Rendering: every public route is pre-rendered to static HTML at build time (SSG). The member
// dashboard, login and onboarding render on the client because they read the member's own data
// from the browser (there is no server data source yet). Nothing needs per-request SSR, so the
// site builds to plain static files (`out/`) and keeps deploying to Cloudflare Pages.
// When a backend arrives (Supabase), drop `output: 'export'` and deploy with a Node/Edge runtime
// to use request-time rendering, revalidation and on-the-fly image optimisation (docs/ARCHITECTURE.md).
const nextConfig: NextConfig = {
  output: 'export',
  reactStrictMode: true,
  // static export has no image-optimisation server; images are served as authored (already WebP/JPEG)
  images: { unoptimized: true },
  typescript: { tsconfigPath: 'tsconfig.next.json' },
  // The page components import 'react-router-dom'; in the Next build that resolves to a small
  // adapter over next/navigation (src/lib/router-compat.tsx). The Vite admin portal keeps the real package.
  turbopack: {
    // this folder is the app root (the repo root above holds docs and other projects)
    root: fileURLToPath(new URL('.', import.meta.url)),
    resolveAlias: { 'react-router-dom': './src/lib/router-compat.tsx' },
  },
  // only these extensions are routes, so nothing in src/ is mistaken for a page
  pageExtensions: ['tsx', 'ts'],
};

export default nextConfig;
