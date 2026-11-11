# Integration checklist

- [ ] Inspect existing JAAGO landing-page components and shared GSAP setup.
- [ ] Install `gsap` only if missing; avoid duplicate package installs.
- [ ] Register `SplitText`, `TextPlugin` and `ScrollTrigger` once.
- [ ] Mark only the “Small Acts, Bigger Tomorrow” hero phrase with `data-typewriter`.
- [ ] Add accessible full text for screen readers.
- [ ] Mark plain-text section headings with `data-word-slide`.
- [ ] Do not mark paragraphs, navigation, cards, buttons or footer labels.
- [ ] Attach the hook to the landing-page root ref.
- [ ] Import the CSS once.
- [ ] Check reduced-motion behaviour.
- [ ] Check mobile / tablet / desktop text wrapping.
- [ ] Check React Strict Mode and route navigation for duplicate animations.
- [ ] Run `npm run build` and inspect browser console for errors.
