# JAAGO DriftWall · React Bits JS + CSS kit

This kit packages the **React Bits DriftWall** component, its exact JavaScript + plain CSS registry source, and a JAAGO-ready example using local photographs from the previously supplied JAAGO kinetic-image asset set.

## What's included

- `src/components/DriftWall.jsx` and `DriftWall.css` — component source from the React Bits `DriftWall-JS-CSS` registry entry.
- `registry/DriftWall-JS-CSS.json` — the captured registry item, including both component files and its empty dependency lists.
- `src/data/jaagoDriftWallItems.js` — 15 local JAAGO photo items; no Picsum dependency at runtime.
- `public/images/drift-wall/` — the 15 local WebP assets referenced by the data file.
- `src/components/JaagoDriftWallSection.jsx` and CSS — an example section configured with the values requested in the brief.
- `ANTIGRAVITY_PROMPT.md` — ready-to-paste integration prompt for your actual website repository.
- `INTEGRATION_CHECKLIST.md` — practical install and verification checklist.
- A minimal Vite preview app so the kit can be run independently.

## Run the preview

Requires Node.js 18 or newer.

```bash
npm install
npm run dev
```

Then open the local address printed by Vite. To check the production bundle:

```bash
npm run build
```

## Add DriftWall to the actual project

From the root of the actual React project, the registry install command supplied for this component is:

```bash
npx shadcn@latest add @react-bits/DriftWall-JS-CSS
```

If your shadcn setup does not resolve the short registry alias, use the direct React Bits registry URL documented by React Bits:

```bash
npx shadcn@latest add https://reactbits.dev/r/DriftWall-JS-CSS
```

The registry reports `registryDependencies: []` and `dependencies: []`. The component uses React hooks and browser APIs only. There is no GSAP, Framer Motion, Three.js, OGL, or other animation dependency to install. Your app must already have `react` and `react-dom`, as any React app does.

If Antigravity integrates the bundled files manually, copy:

- `src/components/DriftWall.jsx`
- `src/components/DriftWall.css`
- `src/data/jaagoDriftWallItems.js`
- `public/images/drift-wall/*`

Keep the relative CSS import in `DriftWall.jsx`, and keep the local image URLs rooted at `/images/drift-wall/` for Vite or a conventional public directory. For Next.js, keep the component client-side and ensure the public assets resolve at those same root paths.

## Recommended placement in JAAGO

Use DriftWall as a **community photo showcase** or **JAAGO moments** section. It is visually interactive and is better suited to a dedicated content block than to sit behind dense text, forms, or navigation. Preserve the existing Kinetic Image Grid hero/background, Active Missions section, Our Impact section, and Submission Gallery. Do not install this as a second full-page background on top of the existing kinetic layer.

The example section is a starting point. Antigravity should inspect the real page and reuse an existing community-photo showcase slot if one exists. If no suitable slot exists, add a compact showcase after Active Missions and before Our Impact, matching the live site spacing, typography, and palette.

## Component usage

The example uses the requested values: 5 columns, 200 × 132 tiles, 18px gap, 16° tilt, -14° turn, 1200px perspective, 120px depth, speed 42, upward drift, 0.45 variance, 0.6 parallax, 64px hover lift, 0.6 fade, 0.55 dim, and `#060010` overlay.

Replace the 15 image entries with your live gallery or community story assets when ready. Add an `href` to an item only when there is a real destination to open. Keep the array stable at module scope rather than recreating it on every render.

## Important integration note

This ZIP is an integration kit, **not a modified copy of the whole production website**. The actual site repository was not part of the files available in this chat. The Antigravity prompt is written to have the agent inspect that repository, choose the exact insertion point, preserve existing page behaviour, and report the files it changes. Do not replace the entire app with this Vite preview.
