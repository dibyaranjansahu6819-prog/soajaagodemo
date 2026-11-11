# GSAP Draggable carousel — integration notes

This package adds a real reference implementation for the five Our Impact statistic cards.

## What the interaction does
- Drag with mouse or swipe with touch.
- Momentum after release using InertiaPlugin.
- Snap to the nearest card.
- Clamp movement to the true content bounds.
- Re-measure when responsive card widths change.
- Provide previous/next buttons and keyboard arrow support.
- Preserve vertical page scrolling on touch devices.
- Disable momentum for users who prefer reduced motion.

## In an npm-based project

```bash
npm install gsap
```

```js
import { gsap } from "gsap";
import { Draggable } from "gsap/Draggable";
import { InertiaPlugin } from "gsap/InertiaPlugin";
import { initImpactDraggableCarousel } from "./spec/gsap-draggable-carousel.js";

gsap.registerPlugin(Draggable, InertiaPlugin);
const cleanup = initImpactDraggableCarousel(sectionElement, { gsap, Draggable });
// Call cleanup when the component unmounts.
```

Keep the same GSAP version for all imports. For plain HTML, see the complete CDN demo in `examples/gsap-draggable-impact-carousel/`.

## Run the demo
Open `examples/gsap-draggable-impact-carousel/index.html` with Live Server while connected to the internet. The demo loads GSAP 3.15.1, Draggable, and InertiaPlugin from jsDelivr.

## Important integration notes
- The uploaded source package is a design/spec handoff, not the live website source. Use the updated `PROMPT.md` with the actual website open in Antigravity/Cursor/Claude.
- Keep the reference screenshot's five-card desktop layout unchanged. Dragging activates when the responsive layout creates overflow.
- Do not apply `.our-impact__viewport` around unrelated page sections.
