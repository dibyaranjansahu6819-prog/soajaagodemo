# Antigravity Master Prompt — JAAGO Submission Gallery 3D Auto-Rotating Ring

You are editing my existing JAAGO website. I want you to replace the current flat Submission Gallery grid or earlier side-to-side coverflow with a **CSS 3D Auto-Rotating Ring Carousel** based on the supplied `autoRun3d` and `animateBrightness` animation.

## Source of truth for the new effect

The new effect is the 3D ring implementation in:

- `src/components/SubmissionGalleryCoverflow.jsx`
- `src/components/SubmissionGalleryCoverflow.css`

The previous GSAP coverflow motion reference in `references/gsap-3d-coverflow-reference.mp4` is now legacy context only. **Do not recreate the previous side-to-side GSAP coverflow.** Use the rotating ring effect described below.

## Main task

1. Inspect the existing project first. Identify the current Submission Gallery component, its real item data, images, heading, subtitle, and View Full Gallery destination.
2. Integrate the supplied component into that exact location. Do not create a second gallery section and do not leave the old gallery visible underneath it.
3. Preserve the existing heading **Submission Gallery**, subtitle **Moments of change. Real people. Real impact.**, and the **View Full Gallery →** action. Keep the same route/click destination currently used by the website.
4. Preserve all real submission records and original image assets from the project. Do not replace live content with `demoGalleryItems.js`. Map the existing data to:
   - `id`
   - `category`
   - `title`
   - `image` (existing image URL/path)
   - `alt` (optional accessible description)
   - `accent` (optional fallback colour)
5. The ring supports any number of submissions. It must not be hardcoded to ten panels. With ten items, the panels naturally use 36-degree spacing and 2-second staggered brightness delays. With a different count, calculate the angle and delay from the real item count.
6. This supplied ring uses CSS keyframe animation. **Do not use GSAP to drive this component's ring rotation.** Do not uninstall GSAP from the wider JAAGO project because other parts of the website may still use it. The standalone demo no longer needs a GSAP dependency.

## Required animation behavior

Create a continuous circular ring of image cards. Each card is positioned at the center of the stage, rotated around the Y-axis, then pushed outward using `translateZ()`.

Use the supplied motion:

```css
@keyframes autoRun3d {
  from {
    transform: perspective(800px) rotateY(-360deg);
  }
  to {
    transform: perspective(800px) rotateY(0deg);
  }
}

@keyframes animateBrightness {
  10% { filter: brightness(1); }
  50% { filter: brightness(0.1); }
  90% { filter: brightness(1); }
}
```

Use these settings and behaviors:

- Full ring rotation duration: 20 seconds, linear, infinite.
- Each image card is evenly spaced around 360 degrees: `angle = 360 / itemCount`.
- Each card gets a staggered negative brightness-animation delay: `-(20 * index / itemCount)` seconds.
- Card radius should be responsive and large enough to separate image panels without creating horizontal page overflow.
- Cards use `transform-style: preserve-3d`, `backface-visibility: hidden`, and rounded image corners.
- Hovering over the ring pauses both the rotation and brightness animation. Keyboard focus inside the ring should also pause it.
- Include an explicit Pause/Resume control for touch users and accessibility.
- Previous/Next controls rotate the ring by one card position. Left/right keyboard arrows and touch swipe should do the same.
- Clicking a card calls the existing `onItemSelect(item, index)` callback so the website's current detail modal or route can remain connected.
- The View Full Gallery action must keep its original destination.

## Visual direction

- Keep JAAGO's existing light background and typography. The black/green background in any old animation reference is not an instruction to recolour the website.
- Use the original gallery photos as image cards with `object-fit: cover`.
- Keep each category badge near the top-left and each submission title near the bottom over a readable dark gradient.
- Use restrained shadows and border treatment. Avoid neon colours, extra decorative labels, and unrelated UI.
- Keep the gallery heading and View Full Gallery link in their current visual position.
- The central/front-facing image should naturally appear most prominent due to the 3D perspective. Preserve the brightness wave so emphasis moves around the ring.

## Responsive and accessibility requirements

- Desktop: show a clear rotating ring with several image panels visible around the front arc.
- Tablet: reduce card dimensions and ring radius to keep the effect within the content width.
- Mobile: use smaller cards and a tighter radius. Clip the stage internally so the page itself never gets horizontal overflow.
- Respect `prefers-reduced-motion`. Disable continuous rotation and brightness animation when the user requests reduced motion. Keep the manual controls usable.
- Use semantic buttons, accessible names for controls, visible keyboard focus, and meaningful image alt text.
- Ensure all cards remain clickable and do not overlap controls.

## Integration and cleanup rules

- Reuse the supplied component and styles where appropriate. Adapt import paths to the existing project structure rather than blindly copying folders.
- If the project uses Next.js App Router, add `"use client"` at the top of the component because it uses React state and event handlers.
- If the project uses Vite or another React bundler, use its existing import conventions.
- Do not add GSAP solely for this gallery. Do not remove GSAP from the main application if other components use it.
- Do not rewrite the navbar, page layout, fonts, global CSS, other galleries, or unrelated components.
- Do not use screenshot-cropped demo images in production. They are included only so the standalone preview works. Map the site's existing original photo assets instead.

## Verify before finishing

1. Run the project build and fix errors caused by this integration.
2. Confirm the ring rotates continuously and completes a full rotation in approximately 20 seconds.
3. Confirm hover and focus pause both ring rotation and brightness movement.
4. Test Pause/Resume, previous/next, card click, keyboard arrows, and mobile swipe.
5. Confirm the View Full Gallery action still navigates to its original destination.
6. Confirm all original submissions remain present and there is only one Submission Gallery section.
7. Check desktop, tablet, and mobile widths. There must be no horizontal page overflow.
8. Report which existing files were changed and whether the production build passed. Do not claim a successful build if you did not run it.

Implement this now in the existing project. Make the smallest focused changes necessary and keep the rest of JAAGO untouched.
