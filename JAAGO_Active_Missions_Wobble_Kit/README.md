# JAAGO Active Missions — Wobble Card Enter Kit

This kit adds a springy GSAP entrance to the existing Active Missions cards shown in the reference screenshot. It is designed to animate the cards without redesigning them.

## Effect

- Cards begin 50px lower and transparent.
- Each card gets its own random starting rotation between -15° and +15°.
- Cards animate in with a 0.8s `elastic.out(1, 0.5)` ease and 0.15s stagger.
- The animation starts when the Active Missions section enters the viewport.
- It runs once, so the cards do not wobble every time the user scrolls past.

## Install

From the root of your React project:

```bash
npm install gsap
```

If GSAP is already in `package.json`, do not install it again.

## Integrate

1. Copy `src/hooks/useWobbleCardEnter.js` into your project's source tree.
2. In the component that renders the Active Missions section, import the hook:

   ```jsx
   import { useWobbleCardEnter } from "./hooks/useWobbleCardEnter";
   ```

   Adjust the relative path to match your folder structure.

3. Create the animation ref near the top of the component:

   ```jsx
   const missionsRevealRef = useWobbleCardEnter();
   ```

4. Attach the ref to the section/grid that wraps only the Active Missions cards:

   ```jsx
   <section ref={missionsRevealRef} className="active-missions-section">
     {/* Keep your existing Active Missions heading and card markup. */}
     <div className="active-missions-grid">
       {missions.map((mission) => (
         <article className="mission-card" key={mission.id}>
           {/* Keep the existing card content and Join mission button. */}
         </article>
       ))}
     </div>
   </section>
   ```

   Add `mission-card` to each existing mission card's class list. Do not remove its current classes.

5. Keep the grid's existing CSS, image sizing, category/status badges, progress bars, buttons, and responsive breakpoints unchanged.

## Important integration notes

- The hook scopes its selector to the section ref. It will not animate unrelated `.card` elements elsewhere on the page.
- The animation uses `ScrollTrigger` so it begins as the section scrolls into view. This is more faithful to “wobble into view” than running immediately at page load.
- It respects `prefers-reduced-motion`. Users who request reduced motion see the cards normally without the wobble.
- `gsap.context()` and its cleanup prevent duplicated animations during React Strict Mode remounts and component unmounts.
- The hook does not modify card content or data. Keep join buttons, links, click handlers, and API calls as they are.
- If the existing app uses a different card class, either add `mission-card` alongside it or pass the actual selector: `useWobbleCardEnter({ selector: ".your-existing-card-class" })`.

## Quick test

1. Run `npm run dev` (or the project's normal development command).
2. Reload the page and scroll to Active Missions.
3. Confirm the three visible cards enter from below with slightly different rotations and settle smoothly.
4. Scroll away and back. The animation should not replay.
5. Test a narrow viewport. Cards should retain their existing responsive layout.
6. In the browser console, confirm there are no missing GSAP imports or ScrollTrigger errors.

## Files

- `src/hooks/useWobbleCardEnter.js` — reusable React hook.
- `src/examples/ActiveMissionsIntegration.jsx` — minimal integration pattern showing where to attach the ref and card class.
- `docs/ANTIGRAVITY_PROMPT.md` — ready-to-paste implementation prompt.
- `docs/INTEGRATION_CHECKLIST.md` — acceptance checklist.
- `reference/active-missions-reference.png` — supplied visual reference.

This is an integration kit, not a modified copy of your complete website. The actual project source is needed for Antigravity to apply the change directly to your existing component.
