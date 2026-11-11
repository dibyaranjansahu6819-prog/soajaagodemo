# Integration checklist

## Before using Antigravity

- [ ] Open the actual JAAGO website folder in Antigravity.
- [ ] Extract this ZIP outside the live source folder so the agent can inspect the component and prompt.
- [ ] Paste the complete `ANTIGRAVITY_PROMPT.md` into Antigravity.
- [ ] Let it inspect the actual project before choosing the section and file paths.

## After Antigravity edits

- [ ] `DriftWall.jsx` and `DriftWall.css` are imported without path errors.
- [ ] The data array points to real local assets.
- [ ] All images load with no 404 errors.
- [ ] Wall movement is continuous and loops cleanly.
- [ ] Hover/focus lift is visible.
- [ ] The wall fits desktop, tablet, and mobile without page-level horizontal scrolling.
- [ ] Reduced-motion preferences are respected.
- [ ] Existing hero Kinetic Image Grid remains intact.
- [ ] Existing Active Missions, Our Impact, and Submission Gallery remain intact.
- [ ] Project production build succeeds.

## Registry facts

- Component: `DriftWall`
- Variant: JavaScript + plain CSS
- Registry item: `DriftWall-JS-CSS`
- `registryDependencies`: none
- `dependencies`: none
- Extra animation library: none required
- Runtime requirements: existing React app and modern browser APIs (`ResizeObserver`, `requestAnimationFrame`, `matchMedia`).
