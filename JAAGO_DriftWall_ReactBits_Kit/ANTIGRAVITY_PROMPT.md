# ANTIGRAVITY MASTER PROMPT — Integrate React Bits DriftWall into JAAGO

You are working inside the **actual JAAGO website repository**. Integrate the supplied React Bits `DriftWall` component as a polished JAAGO community-photo showcase. Treat this as a focused component integration, not a redesign.

## 1. Inspect before editing

1. Inspect the complete project tree, `package.json`, routing, current landing-page sections, existing image assets, and component conventions.
2. Confirm whether the project is Vite, Next.js, or another React setup. Follow its existing file paths and import conventions. Do not assume this kit's demo root matches the production app.
3. Locate the existing community stories, photo showcase, or similar content section. Prefer that slot. If none exists, add a distinct **JAAGO Moments / Community Stories** section after Active Missions and before Our Impact.
4. Do not put the DriftWall over the existing hero Kinetic Image Grid. Do not replace or modify Active Missions, Our Impact, the Submission Gallery, navigation, routes, forms, or any other unrelated section.
5. Check whether `react` and `react-dom` already exist. They should. Do not add an animation package.

## 2. Use the exact React Bits JS + CSS implementation

Use the files in this ZIP:

- `src/components/DriftWall.jsx`
- `src/components/DriftWall.css`
- `src/data/jaagoDriftWallItems.js`
- `public/images/drift-wall/`

The React Bits registry source is also included at `registry/DriftWall-JS-CSS.json`.

Preserve the `'use client';` directive for Next.js App Router. Keep `import './DriftWall.css';` next to the component. Do not convert the component to TypeScript, Tailwind, GSAP, Framer Motion, or a different animation implementation.

The registry lists no extra registry dependencies and no npm dependencies. The component uses built-in React hooks and browser APIs. Do not install GSAP, `motion`, `three`, `ogl`, or other animation libraries for this component. Reuse the site's existing dependency tree.

If the source is being installed through shadcn, the requested command is:

```bash
npx shadcn@latest add @react-bits/DriftWall-JS-CSS
```

If the alias does not resolve, use:

```bash
npx shadcn@latest add https://reactbits.dev/r/DriftWall-JS-CSS
```

Do not run both commands if the first succeeds. If manual file copying is safer for the existing repository, copy the bundled source and note that choice in the completion report.

## 3. Wire it into the right JAAGO location

Create or update a focused section component, for example `JaagoDriftWallSection.jsx`, and import it into the actual landing page at the location chosen in Step 1. Use the following section-level visual direction:

- A distinct, full-width photo showcase with a dark navy/near-black surface.
- A small uppercase eyebrow such as `JAAGO · COMMUNITY IN ACTION`.
- A short editorial heading and one-line supporting copy. Keep text in the website's current voice and do not add fabricated impact statistics.
- The image wall should be the visual focal point. Keep enough negative space above it and do not cover the rest of the page.
- Match current site typography, spacing, border radius, and blue accent. Avoid adding extra cards around the wall.
- Keep the section content above the effect where needed. Do not add an opaque layer over the actual wall.

Use this exact configuration as the initial target:

```jsx
<div style={{ height: 600 }}>
  <DriftWall
    items={jaagoDriftWallItems}
    columns={5}
    tileWidth={200}
    tileHeight={132}
    gap={18}
    tilt={16}
    turn={-14}
    perspective={1200}
    depth={120}
    speed={42}
    direction="up"
    variance={0.45}
    parallax={0.6}
    lift={64}
    fade={0.6}
    dim={0.55}
    overlayColor="#060010"
  />
</div>
```

Use the provided local `jaagoDriftWallItems` rather than the sample Picsum URLs. The current kit includes 15 real JAAGO image assets and matching local paths. Do not hotlink remote Picsum images in production. If the actual project already has a better canonical image folder, map those real assets instead of duplicating files, but ensure every URL resolves.

Only set an item's `href` when a real page or detail URL exists. Do not invent routes or use `example.com`.

## 4. Responsive and layering requirements

1. Desktop: preserve the five-column wall and the requested 600px showcase height where space allows.
2. Tablet/mobile: prevent horizontal page overflow. Reduce the wrapper height to roughly 420–480px and adjust tile width / columns only as needed so the wall remains visually legible. Keep the source component API unchanged; use responsive wrapper state or a small wrapper-level configuration if necessary.
3. Set the section wrapper to `position: relative`, `isolation: isolate`, and `overflow: hidden` only where required by the current layout. The wall itself must remain within its own frame and must not overlay fixed navigation or unrelated sections.
4. Confirm the effect does not block foreground controls. Keep surrounding links/buttons above the wall if any overlap is intentional.
5. Respect `prefers-reduced-motion`. The component has reduced-motion handling. Do not add another continuous animation on top of it.
6. Check browser console for ResizeObserver / requestAnimationFrame errors. Do not introduce hydration warnings.

## 5. Preserve the rest of JAAGO

- Do not remove the existing Kinetic Image Grid or its GSAP setup.
- Do not remove GSAP from the project because other JAAGO sections may still use it.
- Do not change Active Missions, Our Impact, Submission Gallery, project data, route names, nav links, authentication, forms, or API behaviour.
- Do not globally change `body`, `main`, heading, link, or button styles to make the new section fit.
- Scope new styles under a unique class such as `.jaago-drift-section`.
- Do not add a second copy of any asset already present in the app. Prefer the existing source when possible.

## 6. Verify the integration

1. Run the project's existing development command and confirm the landing page loads.
2. Verify every DriftWall image request returns successfully. No missing images, 404s, broken paths, or remote placeholder dependencies.
3. Confirm the columns drift continuously in opposite directions and loop without visible gaps.
4. Hover over different tiles. The active tile should lift and brighten, while its column responds as in the React Bits source.
5. Move the pointer around the wall and verify the perspective parallax responds smoothly.
6. Test keyboard focus on tiles and ensure visible focus styling appears.
7. Test reduced-motion preference, desktop, tablet, mobile, and page scrolling.
8. Confirm the existing kinetic background, Active Missions, Our Impact, Submission Gallery, and their interactions still work.
9. Run the production build. Fix all newly introduced lint/build/runtime errors.

## 7. Final response to me

Report:

- The exact page/section where DriftWall was inserted and why it is the right location.
- The exact files added/changed.
- Whether you used the shadcn command or manual source copying.
- Any packages installed. Expected answer: none beyond what the project already had.
- Build/dev verification result and any remaining issue.

Do not claim that the integration passed visual or runtime testing unless you actually ran the app and verified it. Do not replace the complete website with this kit's demo app.
