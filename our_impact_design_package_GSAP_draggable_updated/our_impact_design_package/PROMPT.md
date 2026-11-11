# FRONTEND IMPLEMENTATION PROMPT — OUR IMPACT SECTION

You are editing an existing website. Update ONLY the existing “Our Impact” statistics section so that it closely matches the attached `our-impact-final-reference.png`. Treat the screenshot as the visual source of truth. Do not redesign the rest of the website, change the global theme, or rewrite unrelated components.

## 1. Content and structure

Create a clean white section with:
- A header row. On the left, the heading `Our Impact` followed by a compact pale-mint pill containing a small green live dot and the text `Live Data`.
- On the right, a thin vertical divider followed by the italic supporting line: `Real change, verified across Bhubaneswar and Odisha.`
- Under the header, five equal-width statistic cards in one horizontal row on desktop.

Use the existing project data and routes where available. The reference screenshot displays these examples:
1. `1,250+` — `People Reached` — `See impact map`
2. `3,200+` — `Trees Planted` — `Plantation drives`
3. `180+` — `Active Volunteers` — `Join the team`
4. `42+` — `Missions Completed` — `Explore missions`
5. `342+` — `Donors` — `Donate blood`

Each card contains one large number, one label, one subtle thematic outline icon in the upper-right background, and one clickable text link with a right-arrow at the bottom. Keep the cards' text left-aligned.

## 2. Typography — important

- Use **Didone Room** for the large numeric values (including the plus sign). The numbers should have a high-contrast, elegant Didone display-serif appearance, like the screenshot. Use the actual `Didone Room` font asset if the project has it. If it is not available, use the closest locally available high-contrast Didone-style serif. Do not silently invent or download a font asset.
- The `Our Impact` heading should use the same elegant display-serif family or a visually compatible high-contrast serif.
- Labels should be upright (not italic), clear, sturdy, and easy to scan. Match the reference's dark-blue, medium-bold treatment. Avoid thin, handwritten, decorative, or script fonts. Keep normal title case: `People Reached`, not all caps.
- The supporting sentence can be italic serif, as shown in the reference.
- The action links should be bold and readable, with a refined serif treatment matching the reference.

Suggested desktop sizing (adjust to the existing design system):
- Section heading: `clamp(2.4rem, 3.1vw, 3.6rem)`.
- Metric number: `clamp(3.4rem, 4.2vw, 5.2rem)` with compact line-height.
- Card label: `clamp(1.15rem, 1.45vw, 1.65rem)`.
- Action link: `clamp(1.05rem, 1.35vw, 1.5rem)`.

## 3. Cards and spacing

- Pure white page and section background: `#FFFFFF`.
- Cards should also be white, with a very subtle cool-grey border and a soft, diffuse shadow. No coloured card fills, no gradients, no glassmorphism, and no dark backgrounds.
- Use generous internal whitespace. Cards should feel spacious and premium, not crowded.
- Use a large, soft corner radius (roughly `28–36px` on desktop).
- Keep all five cards the same height and align their edges, metric baselines, labels, and action links consistently.
- Use a restrained horizontal gap between cards (roughly `20–26px` at the reference desktop scale).
- On wide screens, keep the five cards in one row. At medium widths, wrap into a sensible grid. On mobile, use one column or a horizontal scroll pattern only if that is already consistent with the site. Never squash the cards or make the text overflow.
- Keep the header comfortably separated from the card row.

## 4. Icons / watermark treatment — do not use emoji glyphs

Use simple outline SVG icons or the project's existing outline icon library. Do NOT use colourful emoji characters. Use these icon concepts:
- People reached: group/users
- Trees planted: sprout/tree
- Active volunteers: handshake/hand-heart
- Missions completed: target/bullseye
- Donors: blood drop/drop

Place each icon as a large watermark in the upper-right area of its card, behind the content layer. It should look like a pale background illustration, not a prominent foreground icon and not a separate icon tile. Do not put a dark square or coloured rounded-square badge behind it.

Use one very light pastel tint per icon, matching the screenshot:
- People: pale powder blue `#B9D9F7`
- Trees: pale leaf green `#D5F1BF`
- Volunteers: pale peach `#F9DDBB`
- Missions: pale lavender `#E5D8FA`
- Donors: pale blush pink `#F5C9D0`

Keep the icon visibly soft against white. Target approximately `0.35–0.45` opacity (or an equivalent light stroke colour). Use a clean thin-to-medium outline stroke. Approximate desktop icon size: `112–132px`. Ensure the icon never competes with the metric or label. It may sit partially behind the number area only if the number remains perfectly legible.

## 5. Exact colour direction

- Main heading and numbers: deep near-black navy `#071629`.
- Labels: dark blue `#123D78` (or a very close existing brand navy).
- Clickable action text and arrows: Caribbean green `#10B88A` (keep it consistent across all five cards).
- Live pill background: very pale mint `#E8F8F2`.
- Live dot and pill text: deep green `#079A73`.
- Card border: very light cool grey `#E9EDF1`.
- Card shadow: subtle cool grey with low opacity. It should add depth without looking like a floating modal.

Do not use saturated multi-colour fills. The only distinct colours should be the five very light icon tints and the Caribbean-green link accent.

## 6. Interaction and finishing details

- Make each action link a real, keyboard-accessible link using the correct existing destination. Add a small right-arrow after the text, aligned neatly with the baseline.
- Use visible hover and focus states. A restrained underline or slight arrow movement is enough. Do not add large animations or distracting motion.
- The `Live Data` pill is informational unless the project already has a real live-data interaction. Do not imply live integration if the data is static.
- Preserve semantic HTML and accessible contrast. Decorative watermark icons should be `aria-hidden="true"`.
- Keep the section responsive and avoid horizontal page overflow.

## 7. Implementation workflow and constraints

1. Inspect the current component, styles, routing, and available fonts/icons before editing.
2. Reuse the existing framework, component conventions, CSS approach, and icon library. Do not introduce a new UI framework or unnecessary dependencies.
3. Modify only the Our Impact section and the smallest amount of section-specific styling needed.
4. Do not change the displayed metrics or destinations unless the existing project data requires it. Use real project data rather than hardcoding sample values where a data source already exists.
5. Check the result at desktop, tablet, and mobile widths.
6. Run the project's existing lint/build checks if available and fix issues introduced by this change.

The final result should feel editorial, minimal, elegant, and premium: white space, Didone Room numerals, upright dark-blue labels, extremely light pastel outline watermarks, and Caribbean-green action links. Match the attached screenshot closely rather than adding new visual ideas.


## 8. GSAP draggable carousel interaction — required

Add a horizontal draggable carousel interaction to the five Our Impact statistic cards. Preserve the screenshot's visual design and the five-card desktop row. The carousel should become draggable whenever the cards overflow their viewport (especially tablet and mobile). Do not force a carousel on wide desktop when all five cards already fit; in that layout, keep the reference screenshot's five equal cards visible together.

### Required behaviour
- Use GSAP `Draggable` for pointer and touch dragging.
- Use GSAP `InertiaPlugin` so a quick drag/flick continues with natural momentum after release.
- Snap the track to the nearest card position after the momentum throw.
- Constrain the track between `x = 0` and `x = -maxScroll`; it must never expose blank space beyond either end.
- Use `edgeResistance: 0.85`.
- Recalculate card width, gap, `maxScroll`, and snap distance after responsive layout changes and window resizing.
- Create only one Draggable instance per carousel. Kill and recreate it safely on resize or component teardown to prevent duplicate listeners.
- When the cards fit, keep the track at `x: 0`, disable drag, and hide/disable carousel navigation controls.
- Preserve clickable links inside each card. Dragging must not make the card actions unusable.
- Support keyboard navigation with Left/Right arrow keys and provide labelled previous/next buttons when the carousel is overflowed. Keep visible focus styles.
- Keep vertical page scrolling available on touch devices (`touch-action: pan-y`).
- Respect `prefers-reduced-motion`: retain manual drag and snapping, but turn off momentum and reduce programmatic transition durations.

### Required markup contract
Use a clipped viewport around the existing card track. Keep the existing `.our-impact__grid` and `.our-impact__card` selectors so the design tokens remain reusable:

```html
<div class="our-impact__carousel-shell">
  <button type="button" data-impact-prev aria-label="Previous impact cards">…</button>
  <div class="our-impact__viewport" role="region"
       aria-roledescription="carousel" aria-label="Our impact statistics"
       tabindex="0">
    <div class="our-impact__grid carousel">
      <!-- five existing .our-impact__card elements, unchanged in content -->
    </div>
  </div>
  <button type="button" data-impact-next aria-label="Next impact cards">…</button>
</div>
```

The buttons should be visually restrained and should only appear when the track actually overflows. Add suitable slide semantics and readable labels, without changing the five metric values or their real destinations.

### GSAP setup
Use the project's existing package manager/framework. With npm, install the current GSAP package (`npm install gsap`) and import `gsap`, `Draggable`, and `InertiaPlugin`. Register both plugins once:

```js
gsap.registerPlugin(Draggable, InertiaPlugin);
```

The working reference implementation is provided in `spec/gsap-draggable-carousel.js` and `spec/gsap-draggable-carousel.css`. Adapt it to the existing component lifecycle (React effect, Vue mount/unmount, or the project's current pattern). Do not paste a second copy if an equivalent carousel utility already exists; integrate the behaviour into the existing component instead.

Important: `inertia: true` requires `InertiaPlugin` to be loaded and registered. Do not silently omit the plugin or claim momentum is working without it. GSAP 3.13+ makes the plugins available through the regular npm package; use a consistent GSAP version for core and plugins.

### Acceptance checks
- Desktop wide: the five cards remain in one row and match the reference, with no unnecessary movement if there is no overflow.
- Tablet: cards remain readable, show a sensible partial row, and can be dragged with momentum and snap.
- Mobile: users can swipe/drag horizontally, snap to cards, and still scroll the page vertically.
- Previous/next buttons and keyboard arrows move exactly one card step and stop at the bounds.
- No horizontal page overflow, blank trailing region, duplicate drag instances, or broken card links.
- The interaction does not change the typography, white card treatment, pastel watermark icons, spacing hierarchy, or action-link colours specified above.
