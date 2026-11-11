# ANTIGRAVITY MASTER PROMPT — Integrate JAAGO Community Spotlight Cards

You are editing the existing JAAGO website. Integrate the supplied Community Spotlight card component into the existing Community Spotlight section. Do not redesign unrelated sections or change the global navbar, footer, typography system, language controls, page spacing, routes, or other animations.

## Reference and exact visual direction

Use `public/community-spotlight-reference.png` as the visual target for the overall section. Use the card's original HTML/CSS reference supplied by the user as the styling foundation.

Preserve these design traits:
- Off-white / warm light section background.
- Small blue `COMMUNITY` eyebrow.
- Large bold navy `Community Spotlight` heading.
- Yellow rounded `Top Contributors This Week` highlight.
- Blue `View All Contributors →` action aligned to the right on desktop.
- Four cards in one row on wide desktop, two columns on tablet and one column on mobile.
- Each card has a thick near-black border, hard offset black shadow and square corners.
- Coloured header with diagonal repeating stripes, subtle oversized watermark initials, and a square profile photo at the bottom-left.
- Warm off-white content area, small muted handle, large uppercase contributor name, and short contribution summary with a red left rule.
- Black footer with spaced yellow `+ VIEW PROFILE` text.

## Required changes from the supplied original card

1. The top-right green outlined badge must NOT say `ONLINE`. It must display the contributor's category, for example `HEALTH`, `EDUCATION`, `COMMUNITY`, or `ENVIRONMENT`. Support other JAAGO categories too, such as Rural Development and Arts & Culture. Keep the green badge treatment, dark border and offset shadow.
2. Remove the initials tile (`NJ`, `GM`, `BS`, etc.) as the visible profile identity. Put the contributor's actual profile picture in that square position instead. Use a square, cropped `object-fit: cover` photo with a thick dark border. Keep the striped coloured header and subtle giant watermark initials behind it. If a picture is missing or fails to load, show a neat initials fallback in the photo frame.
3. Replace `Projects`, `Followers`, and `Rating` completely. The three equal-width cells must become:
   - Upvotes, with a thumb-up icon and count.
   - Replies, with a message/comment icon and count.
   - Share, with a share icon and count/action.
   Use clear, recognisable icons and labels. Do not leave any rating, initiative, project or follower metrics in the card.
4. Keep the footer action as `+ VIEW PROFILE` and connect it to the existing profile route or a profile-detail modal.
5. The upvote control should visibly toggle its active state. Connect it to the existing backend if one exists. If not, keep the local interaction but clearly mark persistence as not yet connected. Do not invent a backend or claim votes are saved.
6. Connect Replies to the existing discussion/reply UI. If no such UI exists, expose a callback and leave a clearly documented integration point rather than creating a dead button.
7. Share should use the Web Share API where supported and clipboard fallback where available. If the project already has a share utility, use it.

## Source files in this kit

- `src/components/CommunitySpotlight.jsx` — React component and icon SVGs.
- `src/components/CommunitySpotlight.css` — card styling and responsive layout.
- `src/data/communityContributors.js` — sample data only; replace it with the project's real data source.
- `README.md` — installation, usage, component props and data shape.
- `public/community-spotlight-reference.png` — supplied visual reference.

## Integration instructions

1. Inspect the existing project structure, framework, routing and current Community Spotlight component before editing.
2. Reuse the supplied component and CSS where possible. Adapt import paths to the project's conventions. Do not create duplicate React roots or a second app shell.
3. Replace the current rounded discussion cards only in the Community Spotlight section. Preserve the section's placement in the page.
4. Use the actual contributor data available in the project or its connected backend. Do not publish the demo names, portrait URLs, stories or counts as real JAAGO data. If actual data is not available, use the existing seeded/test data and label it as demo content.
5. Replace remote demo avatar URLs with approved local images, existing profile-image URLs or storage URLs already used by the site. Do not scrape or guess people's identities.
6. Map each card's fields to the project's data model:
   - name / display name
   - handle / username
   - profile photo URL
   - JAAGO category
   - contribution or featured discussion summary
   - upvote count
   - reply count
   - share count, if tracked
   - profile route / identifier
7. If the current backend supports voting and replies, connect these actions using existing APIs and authentication. Prevent duplicate votes per user according to the current data model. Never trust a client-side count as the source of truth.
8. Keep the category label visible even when the contributor is offline. It is a category chip, not an online-presence indicator.
9. Preserve accessible button labels, keyboard focus rings, meaningful image alt text and reduced-motion support.
10. Ensure text does not overflow for long names, handles or category names. Keep card heights visually aligned without clipping contribution summaries.

## Quality checks — do not skip

- Run the project's existing lint/type-check/build commands.
- Verify no duplicate CSS selectors or broad global styles leak into other sections.
- Test desktop (four cards), tablet (two cards), and mobile (one card).
- Test a failed/missing profile image and confirm the initials fallback.
- Test Upvote toggling, Replies routing, Share fallback and View Profile navigation.
- Confirm there is no `ONLINE`, `Projects`, `Followers`, or `Rating` text remaining in these cards.
- Confirm other page sections remain unchanged.

## Completion report

When finished, list the exact files changed, the data source used, which interactions are truly connected to the backend, and the commands/build checks run. Be explicit about any integration point that still needs backend work. Do not claim the task is complete if the page fails to compile or if the card actions are still disconnected.
