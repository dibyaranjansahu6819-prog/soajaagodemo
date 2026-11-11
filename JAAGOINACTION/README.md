# JAAGO Impact Section Kit

A working React + Vite preview package for the JAAGO section shown in the supplied screenshot.

## What is included

- **PillNav**: the JavaScript and CSS from the supplied `PillNav.source.txt`, extracted into `src/components/PillNav.jsx` and `PillNav.css`.
- **MagicBento**: a drop-in grid component with the requested configuration API, cursor spotlight, edge glow, hover lift and click wave. It is implemented locally in `src/components/MagicBento.jsx` and `MagicBento.css` so this preview can run without fetching a component at runtime.
- **Live interactive map**: Leaflet + OpenStreetMap tiles, zoom controls, draggable map, clickable pins, popups and six pillar filters.
- **Responsive page section**: heading, PillNav tabs, map/legend layout and MagicBento pillar cards.
- **Antigravity prompt**: `docs/ANTIGRAVITY_PROMPT.md` explains how to integrate this kit into your existing JAAGO project without replacing the rest of the site.

## Run the preview

Requirements: Node.js 18+ and npm.

```bash
npm install
npm run dev
```

Open the local URL printed by Vite (usually `http://localhost:5173`).

Production build check:

```bash
npm run build
```

## Important source note about MagicBento

The official React Bits registry endpoint and component docs were checked. The registry describes MagicBento as a bento grid with cursor-following edge light and a click wave, and lists `MagicBento.jsx` plus `MagicBento.css`. The raw component body could not be extracted through the available registry response in this environment. Therefore, the included `MagicBento.jsx` is a self-contained local implementation matching the requested props and interaction style, **not a byte-for-byte copy of React Bits' upstream source**.

To install/sync the upstream React Bits version in an existing project, run:

```bash
npx shadcn@latest add @react-bits/MagicBento-JS-CSS
```

If you replace the local implementation with the upstream version, review its prop names before retaining the exact `columns`, `rowHeight`, `gap`, `radius`, and `theme` configuration used here.

## Live map and sample data

`src/data/initiatives.js` currently contains demo records with approximate sample coordinates around Bhubaneswar. These are **not confirmed JAAGO programme locations**. Replace titles, descriptions and coordinates with verified initiative data before deploying the website. The map itself is live: it fetches map tiles from OpenStreetMap and supports pan, zoom, marker popups and category filtering. Initiative details remain static until connected to your database/API.

OpenStreetMap attribution is shown in the map. Follow the tile usage policy and avoid heavy production traffic against the public tile server; use a suitable tile provider if traffic grows.

## Existing project integration

1. Copy `src/components/MagicBento.jsx`, `MagicBento.css`, `PillNav.jsx`, `PillNav.css`, `ImpactMap.jsx`, `ImpactMap.css`, `JaagoImpactSection.jsx`, and `JaagoImpactSection.css` into your project components folder.
2. Copy `src/data/initiatives.js` or replace it with your real data adapter.
3. Install `leaflet` and `react-leaflet` if they are not already installed:

   ```bash
   npm install leaflet react-leaflet
   ```

4. Import Leaflet CSS once in your app entry point:

   ```js
   import 'leaflet/dist/leaflet.css';
   ```

5. Render `<JaagoImpactSection />` where the current JAAGO impact-map section belongs.
6. Keep your existing site navbar/header unless you specifically intend to replace it. The included PillNav is used for the three in-section tabs, matching the supplied reference layout.

For Next.js App Router, add `'use client';` to the top of the interactive components and dynamically import `ImpactMap` with `ssr: false` if Leaflet tries to access `window` during server rendering.
