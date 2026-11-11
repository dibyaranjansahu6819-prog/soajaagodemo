# JAAGO Homepage — Hero Typewriter + Featured Event Electric Border Fix

You are editing the existing JAAGO website codebase. Make the two requested UI changes directly in the existing project. First inspect the repository and understand its current framework, component structure, styling approach, GSAP setup, and the files related to the homepage. Do not rebuild the page or replace existing components unnecessarily.

## Goal

Implement only these two changes:

1. Add a GSAP character-by-character typewriter animation to the Hero Heading / Main Headline (H1):
   **Small acts. A bigger tomorrow.**
2. Fix the electric border used by the Featured Event Card. The border currently extends slightly outside the card. Make the effect fit precisely inside the Featured Event Card's own bounds.

Preserve the existing JAAGO visual design, layout, content, responsive behavior, colors, typography, buttons, carousel, and all unrelated functionality.

---

## Task 1 — Hero H1 typewriter animation

### Target

Find the homepage `HeroSection`, `HeroContent`, or equivalent component and identify the existing H1 that displays:

**Small acts. A bigger tomorrow.**

Animate this existing heading. Do not create a second heading or change the wording.

### Required behavior

- Text must appear character by character, from left to right, like a typewriter.
- Use GSAP with the GSAP TextPlugin, following this pattern:

```js
gsap.to(target, {
  text: { value: "Hello, World!" },
  duration: 2,
  ease: "none"
});
```

- Check whether GSAP and TextPlugin are already installed and configured before adding dependencies. Reuse the project's existing GSAP setup. Do not install a duplicate animation library.
- Register TextPlugin correctly if the current setup requires registration.
- Aim for approximately 2 seconds for the complete headline, adjusting timing slightly if needed to keep the typing smooth and readable.
- Animate once when the hero first appears. Do not continuously restart or loop the typing animation on every render.
- Add a slim blinking typewriter cursor at the end of the text. It should blink while typing and may continue blinking after the headline finishes.
- Keep the existing heading font, weight, size, line-height, alignment, and responsive behavior.
- Preserve the blue accent styling of the word **bigger**. The words before and after it must retain their existing dark text color.
- Preserve the existing line break/layout visible in the current design where practical. Do not let the animation cause a noticeable layout jump.
- The cursor must follow the final character, including when the heading wraps on smaller screens.

### Important implementation detail: preserve the highlighted word

Do not animate the entire H1 as plain text if that removes the blue styling on `bigger`. Use separate inline text segments inside the same H1, for example:

- Segment 1: `Small acts.`
- Segment 2: ` A `
- Segment 3: `bigger` (retain the existing blue accent class/style)
- Segment 4: ` tomorrow.`

Use a single GSAP timeline to animate these segments in sequence with TextPlugin. Keep the cursor as the final inline element after the last segment. Adapt the exact markup to the existing framework and component conventions rather than blindly copying this example.

### Accessibility and stability

- Keep one semantic H1 for the page.
- Ensure assistive technology can access the complete headline without waiting for the animation. A suitable approach is a visually hidden full-text label and an `aria-hidden` animated visual presentation, or another accessible pattern that fits the project's existing conventions. Avoid duplicate announcements.
- Respect `prefers-reduced-motion`: when reduced motion is enabled, show the complete headline immediately and skip the typing/blinking animation.
- Use the framework's correct lifecycle pattern for GSAP (for example, refs plus `gsap.context()` and proper cleanup in React). Kill/revert timelines and animations on unmount so they do not leak or run against detached elements.
- Avoid direct DOM mutations that fight the framework's rendering lifecycle.
- Prevent the cursor from changing the H1's line wrapping or causing horizontal overflow.

---

## Task 2 — Constrain ElectricBorder to the Featured Event Card

### Target

Locate and inspect the existing file named `ElectricBorder.source.txt` and trace how its electric-border effect is applied to the `FeaturedEventCard` (or the equivalent event information panel showing `EDUCATION`, `Synced with active poster`, `Teaching Mission — Sundarpada`, date, location, and volunteer count).

Fix the existing implementation. Do not add a second electric border or create a separate decorative frame.

### Required behavior

- The electric border must align exactly with the outer rectangular bounds of the Featured Event Card.
- No electric line, glow, SVG stroke, canvas drawing, pseudo-element, or transformed layer should visibly spill beyond the card's edges.
- Keep the effect attached to the card itself when the card moves or resizes.
- Match the card's existing border radius precisely, including on responsive layouts.
- Keep the card's content, padding, size, and position unchanged.
- The border must not overlap or block clicks on the card's content or buttons.
- Do not alter the event carousel or apply this correction to unrelated cards.

### Implementation guidance

Inspect the actual source before changing values. Identify the reason the border overflows, such as negative inset, excess width/height, transform scale, SVG viewBox/stroke alignment, canvas dimensions, blur/filter spread, or an absolutely positioned wrapper.

Then make the smallest correct fix. A good structure is:

- Featured Event Card remains the positioning parent (`position: relative`).
- The border-rendering layer is positioned with `inset: 0` and uses the card's exact width and height.
- The border layer uses `box-sizing: border-box`, `pointer-events: none`, and the same border radius as the card.
- Clip the border-rendering layer to the card's rounded bounds when necessary (for example, `overflow: hidden` on a dedicated border layer or an appropriate rounded clip path). Do not clip the event card's text/content accidentally.
- Ensure SVGs or canvases use the actual card dimensions and do not add extra dimensions or offsets.
- If a glow/filter is causing the spill, reduce or clip that effect inside the card bounds rather than moving the whole card or shrinking the card itself.
- Keep the border visually visible along the card perimeter. Do not hide the effect entirely just to remove the overflow.

Use the project's existing CSS variables/design tokens for border radius where available. Avoid arbitrary hard-coded offsets unless the source proves they are necessary.

---

## Work process

1. Inspect the project structure and locate the homepage hero component, Featured Event Card component, GSAP setup, styles, and `ElectricBorder.source.txt`.
2. Confirm how the existing card border is rendered before editing it.
3. Make the two targeted changes in the existing files. Reuse existing utilities and naming conventions.
4. Add or adjust only the dependencies that are genuinely required. Do not upgrade unrelated packages.
5. Run the available lint, type-check, build, or test commands from the project. Fix errors caused by your changes.
6. Check the page at desktop and mobile widths. Confirm the H1 remains readable and the electric border remains inside the Featured Event Card.
7. Review the final diff. Remove temporary code, debug logs, unused imports, and duplicate styles.

## Strict scope limits

- Do not redesign the JAAGO homepage.
- Do not change the hero description, badges, event details, CTA buttons, navbar, SOS ticker, carousel cards, or Demo Mode button.
- Do not change the wording or color treatment of the H1.
- Do not replace GSAP with CSS-only typing, a new animation package, or a GIF.
- Do not remove the electric-border effect.
- Do not change the Featured Event Card's dimensions or layout to conceal the overflow.
- Do not modify unrelated files or refactor unrelated components.

## Definition of done

The work is complete only when all of the following are true:

- [ ] The H1 reads exactly: `Small acts. A bigger tomorrow.`
- [ ] The H1 types out character by character using GSAP TextPlugin.
- [ ] The word `bigger` stays blue throughout the animation.
- [ ] A blinking cursor appears at the end of the typed headline.
- [ ] The animation runs once, cleans up correctly, and respects reduced-motion preferences.
- [ ] The electric border is confined to the Featured Event Card's exact rounded bounds.
- [ ] No border or glow spills beyond the card at desktop or mobile sizes.
- [ ] Card content, spacing, dimensions, and interactions remain unchanged.
- [ ] The existing project build/lint/type checks pass, or any pre-existing failure is clearly reported.

## Final response expected from the code editor

After implementation, report:

1. Files changed and what changed in each.
2. How TextPlugin and the typewriter timeline were implemented.
3. What caused the ElectricBorder overflow and exactly how it was constrained.
4. Commands/tests run and their results.
5. Any remaining limitation, if one genuinely remains.

Make the changes directly. Do not respond with instructions for me to implement them manually.
