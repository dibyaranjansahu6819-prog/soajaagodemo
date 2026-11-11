OUR IMPACT SECTION — DESIGN + GSAP DRAGGABLE CAROUSEL PACKAGE

Contents
- PROMPT.md: updated ready-to-paste instructions for Antigravity, Cursor, Claude, etc.
- STYLE_SPEC.md: visual direction and responsive interaction spec.
- spec/design-tokens.css: reusable section-scoped tokens and carousel starter CSS.
- spec/gsap-draggable-carousel.js: framework-friendly GSAP Draggable reference helper.
- spec/GSAP_DRAGGABLE_INTEGRATION.md: install and integration notes.
- examples/gsap-draggable-impact-carousel/: standalone working demo (HTML, CSS, JS).
- reference/our-impact-final-reference.png: visual source of truth.

HOW TO USE WITH YOUR WEBSITE
1. Open your actual website source folder in Antigravity/Cursor/Claude.
2. Attach the reference PNG from the reference folder.
3. Paste the full updated PROMPT.md.
4. Ask the coding assistant to inspect and modify only the existing Our Impact section.
5. Tell it to reuse your site's existing routes, data, framework, and styling conventions.
6. Verify desktop, tablet and mobile. The five cards should stay together on wide desktop and become draggable when they overflow at narrower widths.

TRY THE GSAP INTERACTION FIRST
- Open examples/gsap-draggable-impact-carousel/index.html with VS Code Live Server.
- The demo loads GSAP 3.15.1, Draggable, and InertiaPlugin from jsDelivr, so internet access is required.
- Drag/swipe the cards. They glide with momentum and snap to the nearest card. Use arrow keys or the previous/next controls as alternatives.

IMPORTANT
- The uploaded ZIP was a design handoff package, not the live application's source code. This updated ZIP adds implementation guidance and a runnable reference demo; it does not edit or deploy the actual website.
- InertiaPlugin must be loaded and registered for momentum. Use GSAP 3.13+ and keep the core and plugins on the same version.
- Keep the screenshot as the source of truth. Preserve real project metrics and destinations; do not invent data or links.
