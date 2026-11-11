# Antigravity prompt: JAAGO SOS black-and-white bending marquee

Read the existing repository and `final_architecture.md` before making changes. Replace the previous JAAGO SOS banner implementation with the supplied `JaagoSOSBendingMarquee.tsx` and `JaagoSOSBendingMarquee.css`. Keep the UI consistent with the attached reference video/image. Do not create a separate SOS system.

## Exact visual geometry — follow the reference

- Use a pure black (`#111111`) ribbon with white (`#FFFFFF`) scrolling text. No red/orange gradient, no glow, no shadow, no CTA pill, and no siren icon in the ribbon.
- The ribbon silhouette is asymmetric at the ends but stable in the middle. The **centre section must remain a straight, flat horizontal band** with parallel horizontal top and bottom edges.
- At the **left end**, the top edge angles down/inward from the outer edge toward the centre section, while the bottom edge angles up/inward. At the **right end**, those slopes reverse: the top edge angles up/outward toward the outer edge and the bottom edge angles down/outward. In other words, the left and right ends bend in opposite directions, while the centre stays level. Match the supplied screenshot's trapezoidal/curved-belt illusion rather than using one symmetrical bowl-shaped curve across the whole width.
- Keep the ribbon full-width. Make the ends' angled transitions visually smooth and continuous; do not show gaps, seams, borders or separate floating pieces.
- The text itself scrolls horizontally through the central band. Use the starburst character `✳` as the repeating separator between text phrases, matching the reference. The starburst replaces the previous siren/icon treatment.
- Repeat the message seamlessly so there is no visible jump at the loop boundary. Use readable medium-weight white type, vertically centred in the straight middle section.
- The whole ribbon is a single clickable link to the actual SOS details page. Do not put nested buttons or links inside it.
- On small screens, preserve the black/white treatment, central text alignment, opposite angled end geometry and readable scrolling. Do not allow text to spill into the white area outside the ribbon.

## Integrate with the real JAAGO SOS system

1. Inspect the current route structure, shared layouts, Supabase client, SOS schema, data hooks, Realtime subscription patterns and role checks before coding. Search for existing SOS components first and replace/refactor them instead of duplicating them.
2. Map the actual active SOS record to the component's `active`, `message` and `href` props. The message must come from the Main Admin-published SOS record. Do not hardcode the sample blood request or assume database field/table names.
3. Render the marquee only when SOS is active and its display message is non-empty. When the SOS is resolved or disabled, hide it.
4. Reuse the existing Supabase Realtime implementation if present. Otherwise add one appropriately scoped subscription that refreshes the active SOS state when an emergency is activated, updated or resolved. Fetch current state on initial load, clean up the subscription, handle errors, and avoid duplicate subscriptions across pages.
5. Mount it once in the appropriate shared layout so it appears on the public site and the required logged-in dashboards without copying it into every page. Confirm placement with the navbar and responsive layouts.
6. Find the real SOS route in the repository and pass it as `href`. The component's `/sos` fallback is not proof that this route exists. If no SOS destination exists, implement the smallest page consistent with the project's design system and architecture.
7. Preserve the architecture's permissions: Main Admin can trigger/resolve SOS; Local Admin cannot. The marquee is display-only. Follow existing auth and member-response flows on the SOS page. Do not weaken RLS or expose service-role secrets in client code.

## Acceptance checks

- Inactive/resolved SOS: no ribbon appears.
- Active SOS: black ribbon, white scrolling text, and `✳` separators appear.
- The centre stays straight; left and right end slopes are opposite as described above.
- Text loops seamlessly, stays inside the ribbon and remains readable on mobile.
- Clicking any point on the ribbon navigates to the existing SOS details route.
- Realtime activation, message update and resolution work without a page refresh when tested against the configured environment.
- Local Admin cannot trigger or resolve SOS.
- Reduced-motion preferences are respected, keyboard focus is visible, and the link has an accessible label.
- Run the project's formatter, lint, type-check and relevant tests. Fix failures where possible.

After implementation, report the files changed, actual route and database fields mapped, Realtime lifecycle, and checks run. Clearly distinguish checks run locally from any live Supabase behaviours that could not be verified.
