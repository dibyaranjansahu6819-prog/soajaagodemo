# JAAGO Community Spotlight — Card Kit

A reusable React component adapted from the supplied Uiverse/Wattorex profile-card HTML/CSS and the JAAGO Community Spotlight reference.

## What this kit implements

- Preserves the striped coloured header, large faint watermark initials, thick black border, offset black shadow and yellow-on-black footer.
- Replaces the green `ONLINE` chip with the contributor's category (`COMMUNITY`, `ENVIRONMENT`, `EDUCATION`, `HEALTH`, etc.).
- Replaces the small initials tile with a square profile photo. A initials fallback appears if an image URL fails.
- Replaces Projects / Followers / Rating with icon-based Upvotes / Replies / Share controls and counts.
- Upvote toggles locally and updates the count. Share uses the Web Share API where available, otherwise copies the profile URL when clipboard access is available.
- Replies and View Profile expose callbacks so they can be connected to the site's existing discussion/profile routes.
- Responsive layout: four cards on wide screens, two on tablets, one on narrow phones.
- No icon library is required; the three icons are inline SVG.

## Run the included demo

Requires Node.js 18+.

```bash
npm install
npm run dev
```

Open the local URL printed by Vite. To create a production build:

```bash
npm run build
```

## Use inside an existing React project

Copy these files into your project:

- `src/components/CommunitySpotlight.jsx`
- `src/components/CommunitySpotlight.css`
- `src/data/communityContributors.js`

Import and render:

```jsx
import CommunitySpotlight from './components/CommunitySpotlight';
import { communityContributors } from './data/communityContributors';

<CommunitySpotlight
  contributors={communityContributors}
  onReply={(person) => openReplies(person)}
  onViewProfile={(person) => navigate(`/community/${person.id}`)}
  onUpvote={(person, isUpvoted) => saveVote(person.id, isUpvoted)}
/>
```

Pass your own callbacks and replace the demo routes. If your app uses React Router, Next.js navigation or another router, wire `onViewProfile` to that router rather than relying on `window.location`.

## Data shape

Each item should include:

```js
{
  id: 'unique-id',
  name: 'Contributor Name',
  handle: '@handle',
  category: 'Education',
  avatarUrl: '/images/contributor.jpg',
  initials: 'CN',
  headerColor: '#a9d8ff',
  contribution: 'A short summary of the contributor’s community contribution.',
  upvotes: 32,
  replies: 18,
  shares: 8,
  profileUrl: '/community/unique-id'
}
```

Categories are plain text, so you can use Health, Education, Community, Environment, Rural Development, Arts & Culture, or your own labels. The category text appears in the top-right green bordered box.

## Important before publishing

- The four sample people, engagement numbers and stories are illustrative demo data. Replace them with real, consented JAAGO profile data.
- The bundled avatar URLs are remote sample portraits. Replace `avatarUrl` with the contributors' approved profile-photo URLs or local image paths. For production, prefer images hosted by your own site or storage bucket.
- The standalone demo's Reply and View Profile handlers are examples. Connect them to your real discussions and profile pages.
- The Upvote component updates local UI state. Persist votes and enforce one-vote-per-user on your backend before launch. Do not treat the client-side count as authoritative.
- Share counts update locally after a share attempt; persist them through `onShare` or a backend event if you need reliable analytics.
