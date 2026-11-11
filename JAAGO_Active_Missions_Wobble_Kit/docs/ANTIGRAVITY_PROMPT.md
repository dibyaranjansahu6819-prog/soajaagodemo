# Antigravity Master Prompt — Add Wobble Card Enter to JAAGO Active Missions

You are editing my existing JAAGO website. I want to add the GSAP **Wobble Card Enter** effect to the cards inside the **Active Missions** section, matching the supplied reference screenshot.

## Goal

Cards should wobble into view with a springy rotation that settles. Use this animation:

```js
gsap.from(".card", {
  opacity: 0,
  y: 50,
  rotation: gsap.utils.random(-15, 15),
  duration: 0.8,
  stagger: 0.15,
  ease: "elastic.out(1, 0.5)"
});
```

Use the provided reusable hook in `src/hooks/useWobbleCardEnter.js` as the preferred React-safe implementation. It preserves the same visual values while giving each card its own random rotation and triggering the effect when the section enters the viewport.

## Target section

The section title is **Active Missions** with the subtitle **Be the change. Join an initiative near you.** It currently contains three mission cards:

1. Bright Minds – After School Learning Program (Education)
2. Green Bhubaneswar – Mega Plantation Drive (Environment)
3. Health for All – Free Health Checkup Camp (Health)

Use the supplied `reference/active-missions-reference.png` as the visual reference for the current design.

## Required implementation steps

1. Inspect the existing project before editing. Identify the actual Active Missions component, how its cards are rendered, the framework/build tool, current GSAP dependencies, and existing CSS class names.
2. Do not rebuild, redesign, replace, or simplify the mission cards. Preserve the exact existing visual design: card dimensions, rounded corners, images, image crop, category badges, Ongoing status badges, titles, location/date rows, volunteer progress labels/bars, blue Join mission buttons, spacing, typography, colours, responsive breakpoints, and all existing data/handlers.
3. Add GSAP only if it is not already installed. If missing, use `npm install gsap` and verify `package.json` and the lockfile are updated.
4. Copy `src/hooks/useWobbleCardEnter.js` from this kit into an appropriate source folder in the project. Update its import path where needed. Register `ScrollTrigger` as shown in the hook.
5. In the existing Active Missions React component, call `const missionsRevealRef = useWobbleCardEnter();` at the top level of the component (not inside a condition or loop).
6. Attach `ref={missionsRevealRef}` to the section or grid that wraps only the Active Missions cards. Add the class `mission-card` to each of the existing mission card root elements, retaining all their current classes. If they already use a suitable unique class, configure the hook selector to use that class instead.
7. Trigger the staggered animation when the section reaches approximately 82% of the viewport (`start: "top 82%"`). Animate once only. Keep `markers: false` in the finished code.
8. Respect `prefers-reduced-motion: reduce`. Do not hide cards for users who prefer reduced motion.
9. Use `gsap.context()` cleanup so the animation is safe with React Strict Mode, route changes, and unmounting. Do not create duplicate ScrollTriggers.
10. Ensure the animation does not interfere with existing card hover effects, focus states, buttons, or click/tap interactions. Do not add a competing CSS `transform` hover animation to the same card root. If the project already animates card transforms on hover, coordinate the effects on a child wrapper or preserve the current hover behaviour without transform conflicts.
11. Avoid animating unrelated `.card` elements in other sections. Scope the selector to the Active Missions section only.
12. Keep the stagger responsive and natural on desktop, tablet, and mobile. Do not alter the card grid layout to make the animation work.

## Animation values to preserve

- Initial opacity: `0`
- Initial Y offset: `50`
- Per-card random starting rotation: between `-15` and `15` degrees
- Duration: `0.8`
- Stagger: `0.15`
- Ease: `elastic.out(1, 0.5)`
- Transform origin: center
- Trigger: section enters viewport
- Replay: no, once only

## Verify before finishing

- Run the project's available lint, type-check, and build commands. Do not claim they passed unless they actually pass.
- Start the dev server and inspect the Active Missions section if the environment supports it.
- Confirm all three cards remain visible and correctly laid out before they animate.
- Scroll down to Active Missions and confirm they enter from below with slightly different springy rotations, staggered by 0.15s, then settle upright.
- Scroll away and return. They must not replay.
- Confirm images, category/status badges, progress bars, Join mission buttons, and links still work.
- Confirm mobile layout remains unchanged.
- Confirm no console errors, missing imports, duplicated ScrollTriggers, or animation on unrelated cards.

## Final response

Tell me which existing files you changed, which files you added, whether GSAP was already installed, and the exact build/test commands and results. If any verification could not be run, state that honestly.

**Important:** Make the change directly in the existing project. Do not merely create a separate demo or replace the section with sample cards.
