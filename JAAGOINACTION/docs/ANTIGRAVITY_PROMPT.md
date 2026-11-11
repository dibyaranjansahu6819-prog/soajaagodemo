# Antigravity implementation prompt — JAAGO Impact Section

You are editing the existing JAAGO website. Use the files in this ZIP as the implementation source and preserve the current site outside the impact section.

## Goal

Replace the current static, empty-looking Impact Map panel with a polished, responsive, truly interactive JAAGO impact section that follows the supplied screenshot's structure:

1. Small uppercase eyebrow: `JAAGO IN ACTION`
2. Heading: `See where change happens.`
3. Supporting text: `Explore our initiatives across Bhubaneswar and beyond.`
4. Three in-section tabs: `Impact Map`, `Our Growth`, `Impact Overview`
5. Main content area: large map on the left and a compact six-pillar legend/filter on the right
6. An interactive MagicBento card grid below the map for the six impact pillars

## Required component usage

- **Use the supplied `PillNav.jsx` and `PillNav.css` extracted from `PillNav.source.txt`** for the three in-section tabs. Do not substitute a plain set of buttons or another navigation component. Keep the light theme, pill item style, fill hover effect and responsive collapse behaviour. The PillNav source file is retained in `reference/PillNav.source.txt` for reference.
- Use `MagicBento.jsx` and `MagicBento.css` for the impact pillar cards. Configure the grid with:

  ```jsx
  <MagicBento
    columns={4}
    rowHeight={200}
    gap={12}
    radius={20}
    enableBorderGlow={true}
    enableSpotlight={true}
    spotlightRadius={300}
    clickEffect={true}
    theme="light"
  >
    {/* six pillar cards */}
  </MagicBento>
  ```

- Use `ImpactMap.jsx` for the map. It is built with Leaflet and OpenStreetMap. Do not replace it with a static map screenshot, decorative dots, or an image.

## Map requirements

- Use real OpenStreetMap tiles with visible attribution.
- The map must pan and zoom, and every marker must open a popup.
- Give each pillar a distinct colour: Education orange, Environment green, Health red, Rural Development blue, Community Welfare teal, Arts & Culture magenta.
- The legend must act as a filter. Selecting a pillar shows only that pillar's pins; selecting it again or choosing `All initiatives` restores all pins.
- Use the sample data in `src/data/initiatives.js` only to demonstrate functionality. Those pins are explicitly demo placeholders, not verified JAAGO locations. Replace them with approved coordinates and real initiative details before production.
- Ensure map height is stable and responsive. If an existing CSS container uses `display:none` to hide tabs, call Leaflet's `invalidateSize()` when the map tab becomes visible.

## Visual direction

- Match the supplied JAAGO screenshot: light neutral background, deep navy text, JAAGO blue accents, softly rounded map/legend panels and restrained shadows.
- Keep the map panel dominant. The right pillar panel should be narrow and visually secondary.
- Use clear, straight, legible sans-serif typography. Avoid playful rounded display fonts for labels.
- Use MagicBento's pointer spotlight, edge glow, hover lift and click wave subtly. Do not overdo glow or saturation.
- Keep card text concise. Use the six pillar labels consistently across the map legend and bento cards.
- Maintain mobile behaviour: map and legend stack, cards become two columns then one column, tabs collapse gracefully.
- Respect `prefers-reduced-motion`.

## Integration constraints

- Inspect the existing app structure and import aliases before changing paths. Do not create duplicate global CSS resets or duplicate React roots.
- Do not overwrite the existing homepage, site header, footer, routing, authentication, language selector or other sections.
- Preserve the current JAAGO logo and existing global font if already configured. The preview header in this kit is only for standalone testing and should not be inserted if the site already has its own header.
- If the project is Next.js App Router, keep interactive components client-side. Dynamically import the Leaflet map with SSR disabled where necessary.
- Keep all new code in the project's existing component conventions and remove only the old static map UI after confirming the new section works.
- If the project already has Supabase, connect initiatives to the existing table/API only after inspecting the schema. Do not invent table or column names. Otherwise keep a small data adapter so a real backend can be connected later.
- Do not label the map `LIVE DATA` while the initiative records are still static. `Live map` may refer to the interactive OSM base map; use `Demo locations` until verified programme data is connected.

## Acceptance checks — all must pass

1. `npm run build` (or the existing project's build command) completes without errors.
2. The three PillNav tabs switch between the Map, Growth and Overview views.
3. The map loads actual OpenStreetMap tiles, not a placeholder background.
4. Map drag and zoom work; markers open their corresponding popups.
5. Each of the six pillar filters correctly filters the marker set, and All restores it.
6. MagicBento cards respond to pointer movement and click, while remaining keyboard accessible where actionable.
7. No horizontal overflow at 375px, 768px, 1024px and desktop widths.
8. Browser console has no React key warnings, missing asset errors or Leaflet marker asset errors.
9. Existing site navigation and unrelated page sections remain unchanged.
10. Demo locations and placeholder metrics are replaced with verified JAAGO data or remain clearly marked as demo before publishing.

Implement the changes, run the build, fix errors, then report the exact files changed and any real-data fields that still need JAAGO confirmation.
