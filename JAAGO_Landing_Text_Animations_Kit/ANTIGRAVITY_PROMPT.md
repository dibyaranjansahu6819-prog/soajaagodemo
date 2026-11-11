# ANTIGRAVITY MASTER PROMPT — JAAGO Landing Page Text Animations

## Goal
Integrate two GSAP text effects into the existing JAAGO landing page without redesigning the page:

1. **Hero typewriter:** Animate the hero phrase **“Small Acts, Bigger Tomorrow”** character-by-character using GSAP TextPlugin.
2. **Word-by-Word Slide:** Animate the existing landing-page section headings word-by-word using GSAP SplitText. Each word rises from below with a subtle rotation and stagger.

## Required behaviour

### A. Hero heading — Typewriter
- Apply the effect only to the main hero phrase “Small Acts, Bigger Tomorrow”.
- Use GSAP TextPlugin with a 2-second typewriter reveal and `ease: "none"`.
- Add a slim blinking cursor after the animated text.
- Preserve the existing hero heading's font, font size, line-height, colour, alignment, responsive sizing and surrounding layout.
- Keep the complete phrase available to assistive technology. Use an accessible label or visually-hidden full-text span so the heading is not announced as empty while typing.
- Do not animate the hero paragraph, buttons, navigation or other hero elements.

### B. Other landing-page headings — Word-by-Word Slide
- Apply this effect to the existing section headings only (for example, headings above About, Impact, Active Missions, Submission Gallery and Community Spotlight sections, wherever those sections exist).
- Use GSAP SplitText with `type: "words"`.
- Animate each word from `opacity: 0`, `y: 40`, `rotation: 5` to its natural position.
- Use `duration: 0.6`, `stagger: 0.1`, `ease: "power3.out"`.
- Trigger each heading when it enters the viewport, once per page visit. Use ScrollTrigger with a sensible start such as `top 85%`.
- Keep the effect subtle and readable. Do not animate every paragraph, card title, button label, navbar item, footer item or body text.
- Only split plain-text headings. If a heading contains icons, links, emphasized fragments or complex inline markup, preserve that structure and animate a plain text wrapper or leave that heading unchanged.

## Implementation requirements
1. Inspect the current project structure and existing GSAP setup before editing.
2. Reuse an already-installed GSAP instance and existing animation utilities. Do not register duplicate animation systems or create competing timelines.
3. If GSAP is missing, install it with `npm install gsap` (GSAP 3.13+ is required for the current SplitText package/import flow). SplitText and TextPlugin are available through the GSAP npm package.
4. Register `SplitText`, `TextPlugin` and `ScrollTrigger` with `gsap.registerPlugin(...)` once in the shared animation module.
5. Use the supplied `src/animations/useJaagoTextAnimations.js` and example component as a starting point. Adapt imports and file locations to the actual project.
6. In React/Next.js, run DOM animation code only on the client. Use a React effect/context and clean up with `split.revert()` and `gsap.context().revert()` on unmount.
7. Avoid direct global selectors that could animate headings outside the landing page. Scope selectors to the landing-page root element.
8. Respect `prefers-reduced-motion: reduce`: show the complete hero phrase immediately and leave headings visible without motion.
9. Ensure the typewriter does not run twice under React Strict Mode or after route remounts.
10. Keep text visible and layout stable before animation. Avoid a blank/zero-height hero heading or layout shift.
11. Preserve all existing content, links, routing, button behaviour, animations, design tokens and responsive breakpoints.

## Integration steps
- Add `data-typewriter` to the hero phrase's animated text element and provide `data-typewriter-text="Small Acts, Bigger Tomorrow"`.
- Keep an accessible full-text label or visually-hidden text alternative.
- Add `data-word-slide` to plain text section headings only.
- Add the provided animation hook to the landing page root component.
- Add the CSS from `src/animations/jaagoTextAnimations.css`.
- Confirm all existing headings remain readable if JavaScript is disabled or reduced motion is enabled.

## Acceptance checklist
- Hero phrase types in once, character-by-character, with a blinking cursor.
- Every marked section heading animates word-by-word when scrolled into view.
- Words rise from 40px below, rotate subtly and stagger by 0.1s.
- No heading flashes invisible and remains visible if animation is disabled.
- No duplicate animations, console errors, hydration warnings or broken text spacing.
- Animation cleanup works when navigating away and returning.
- Mobile wrapping, tablet layout and desktop layout remain correct.
- `npm run build` completes successfully.

**Do not redesign the JAAGO landing page. This task is strictly for the two text effects described above.**
