# JAAGO Landing Page Text Animation Kit

A drop-in implementation guide and React example for two GSAP effects:

- Hero typewriter for **“Small Acts, Bigger Tomorrow”** using TextPlugin.
- Word-by-word slide for landing-page section headings using SplitText and ScrollTrigger.

## Install

From your existing React/Next.js project:

```bash
npm install gsap
```

GSAP 3.13+ is recommended for the current SplitText features. GSAP's current npm package includes the SplitText and TextPlugin modules.

## Files

- `ANTIGRAVITY_PROMPT.md` — paste this into Antigravity after attaching this kit and opening your JAAGO project.
- `src/animations/useJaagoTextAnimations.js` — reusable React hook.
- `src/animations/jaagoTextAnimations.css` — caret, word and accessibility styles.
- `src/components/JaagoLandingTextExample.jsx` — example usage.

## Integrate into the actual project

1. Copy/adapt the hook and CSS into the existing project. Do not replace your landing page with the example component.
2. Attach `useJaagoTextAnimations` to the existing landing-page root wrapper using a React ref.
3. On the hero phrase, add `data-typewriter` and `data-typewriter-text="Small Acts, Bigger Tomorrow"` to the visible text span. Add an accessible full-text alternative as shown in the example.
4. Add `data-word-slide` only to plain-text landing-page section headings.
5. Keep all existing text, design, page sections, buttons, routes and other animations unchanged.
6. Test reduced motion, mobile wrapping, route navigation and the production build.

## Notes

- The hook scopes all selectors to the supplied landing-page root.
- Word headings animate once when they enter the viewport.
- SplitText instances and GSAP timelines are reverted on unmount.
- Reduced-motion users see the full text without movement or typing.
- This is an integration starter, not a modification of your actual JAAGO repository. Antigravity must merge it into your current source files.

## Official references

- GSAP installation: https://gsap.com/docs/v3/Installation/
- SplitText: https://gsap.com/docs/v3/Plugins/SplitText/
- TextPlugin: https://gsap.com/docs/v3/Plugins/TextPlugin/
- ScrollTrigger: https://gsap.com/docs/v3/Plugins/ScrollTrigger/
