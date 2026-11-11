# Antigravity Prompt: JAAGO Segmented Radial Progress

Use the attached reference image and integrate `JaagoRadialProgress.tsx` and `JaagoRadialProgress.css` into the existing JAAGO application.

## Match the reference
- Bright white / very pale blue background.
- 48 distinct rounded radial segments forming the ring.
- Inactive segments in soft cool grey.
- Active segments fill clockwise from 12 o'clock using a blue-to-cyan gradient.
- Clean white central disc.
- Large bold navy score in the centre, with `/ maxScore` underneath (e.g. `420` and `/ 500`).
- Very subtle outer halo and fine circular outlines.
- Keep it simple and clean. Do not add the dark HUD background, orange percentage, extra labels, icons, tick marks, or heavy glow from other concepts.

## Integration
1. Inspect the existing JAAGO Score component and locate its real score data source.
2. Replace only the existing circular indicator with `JaagoRadialProgress`. Preserve the surrounding card, streak, rank, contributor status, points progress and View Breakdown link.
3. Pass the real score and maximum score through props. The sample `420 / 500` is illustrative, not a production hardcode.
4. Keep percentage derived from score / maxScore, clamp values safely, and update the active segments when the score changes.
5. Preserve existing routing, data fetching, authentication, permissions and responsive layout. Do not create a second score data model or modify unrelated features.
6. Ensure SVG gradient IDs are unique if multiple gauges render on one page.
7. Keep accessible semantics and reduced-motion support. The gauge should not become clickable unless the existing ring already has an action.
8. Run existing type-check, lint and build checks, then fix integration errors.

## Report
List the files changed, the existing score field connected, where the component is mounted, and the validation results. Do not claim checks passed unless they were actually run.
