# JAAGO Submission Gallery — 3D Auto-Rotating Ring Kit

A self-contained React + Vite demo and integration kit for presenting JAAGO submission photos in a continuously rotating 3D image ring.

## What's included

- `src/components/SubmissionGalleryCoverflow.jsx` — reusable React component with a continuously rotating 3D ring, manual rotation controls, pause/resume, keyboard support, touch swipe, and item selection callback.
- `src/components/SubmissionGalleryCoverflow.css` — CSS 3D positioning, the `autoRun3d` ring animation, staggered `animateBrightness` effect, and responsive sizing.
- `src/data/demoGalleryItems.js` — eight sample entries based on your current gallery screenshot.
- `public/images/gallery/` — screenshot-derived thumbnail crops so the standalone demo displays immediately. These are preview-only assets.
- `ANTIGRAVITY_PROMPT.md` — detailed prompt to integrate the new ring effect into your actual JAAGO project while preserving content, images and routes.
- `references/` — the supplied current gallery screenshot and the previous coverflow recording. The older video is retained as historical context only; the new CSS ring effect is the source of truth.

## Run the standalone demo

Requires Node.js 18 or newer.

```bash
npm install
npm run dev
```

Open the local URL printed by Vite.

To verify a production bundle:

```bash
npm run build
```

## Animation behavior

The ring completes a full 360-degree rotation in 20 seconds using the supplied `autoRun3d` keyframes. Each image is placed at an equal angle around the ring using `360 / items.length`, so the component works with eight, ten, or any other number of submissions. Each card receives a staggered `animateBrightness` delay so the brightness wave travels around the ring.

Hovering or focusing the gallery pauses both animations. The Pause/Resume button provides the same control for touch users. Previous/Next buttons, left/right keyboard arrows, and touch swipes rotate the ring by one item position. Clicking an image invokes `onItemSelect(item, index)`.

The effect is CSS-based and does not require GSAP. Reduced-motion preferences disable automatic animations while leaving the manual controls available.

## Integrating into the existing JAAGO website

1. Copy `src/components/SubmissionGalleryCoverflow.jsx` and its CSS into your app's component directory.
2. Map your existing live gallery data to `{ id, category, title, image, alt, accent }`.
3. Replace the existing gallery at its current location with `<SubmissionGalleryCoverflow items={mappedItems} ... />`.
4. Preserve the current View Full Gallery destination by passing `viewAllHref` or `onViewAll`.
5. Keep the existing card-selection behavior by passing `onItemSelect` and connecting it to the current modal or detail route.
6. If using Next.js App Router, add `'use client'` at the top of the component.
7. Open `ANTIGRAVITY_PROMPT.md` and give the complete prompt to Antigravity with your existing project open.

Do not use the screenshot-derived preview images in production. Map the site's original image assets instead. Do not uninstall GSAP from the main JAAGO project if other parts of the site use it.

## Accessibility

The gallery region supports left/right keyboard rotation, visible focus styles, semantic buttons, accessible control labels, and touch swipe. Hover and keyboard focus pause the automatic movement. The component respects `prefers-reduced-motion` by disabling continuous animation.
