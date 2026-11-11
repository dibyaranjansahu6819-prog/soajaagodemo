# ANTIGRAVITY MASTER PROMPT — Integrate Trophy Leaderboard Card

You are working inside my EXISTING website repository. Integrate the official Trophy Leaderboard Card component into the current project. Do not create a separate demo app.

Official component documentation:
https://ui.trophy.so/docs/components/leaderboard-card

Starter files:
- `examples/LeaderboardExample.jsx`
- `examples/leaderboard-data.js`
- `INTEGRATION_NOTES.md`

## Phase 1 — Inspect before changing anything

1. Inspect the repository structure, `package.json`, framework, routing, styling system, and existing UI conventions.
2. Identify whether this is Next.js App Router, Next.js Pages Router, Vite React, or another React setup.
3. Identify the correct page/section where a leaderboard belongs. If the intended location is not obvious, ask me before adding a new navigation item or changing page structure.
4. Check whether Tailwind CSS and shadcn/ui are already configured.
5. Report the files you plan to add or edit before making substantial changes.
6. Preserve all existing pages, routes, branding, layout, animations, and functionality.

## Phase 2 — Install the official component

Use Trophy's documented installation command when compatible with the repository:

```bash
npx shadcn@latest add https://ui.trophy.so/leaderboard-card
```

The documented import is:

```jsx
import { LeaderboardCard } from "@/components/ui/leaderboard-card";
```

If the CLI cannot run because the project is not configured for shadcn/ui, do not blindly overwrite configuration. Explain the blocker and follow the official manual installation instructions at the documentation URL, adapting them to the existing project conventions.

Do not install duplicate UI libraries or replace the project's styling system.

## Phase 3 — Implement with mock data first

Use local mock data based on the official documented schema. The component expects:
- `title`
- `fromDate`
- `toDate`
- `podiumRankings`
- `rankings`
- optional `currentUserId`
- optional `runOptions`, `selectedRunId`, and `onRunChange`

Each ranking item should use documented fields:
- `userId`
- `userName`
- `rank`
- `value`
- optional `byline`
- optional `displayed`

Use `examples/leaderboard-data.js` as the initial data source and adapt import paths as needed.

Important:
- `podiumRankings` contains the top three entries.
- `rankings` contains the list entries.
- `currentUserId` should match a real `userId` in the mock data so the current-user highlight can be tested.
- Keep ranks and values consistent. Sort by value descending and assign ranks accordingly.
- Do not invent undocumented component props.
- Do not assume avatar/image props exist. Only use them if the installed component's source or official docs confirm them.

## Phase 4 — Design integration

1. Make the component feel native to the existing website.
2. Respect the current color palette, typography, spacing, border radius, shadows, and responsive breakpoints.
3. Do not redesign unrelated sections.
4. Keep the leaderboard responsive on mobile and desktop.
5. Avoid adding excessive decoration, gradients, animations, or extra cards that conflict with the current design.
6. If the component's default styles clash with the project, make focused changes to the installed component's styles rather than global CSS overrides.
7. Ensure the component remains readable in the site's current theme (light/dark, if applicable).

## Phase 5 — Previous runs (optional)

Only implement previous-run selection if it makes sense for the product. Trophy documents:
- `runOptions`: array of `{ id, label }`
- `selectedRunId`: currently selected run ID
- `onRunChange`: callback receiving the selected run ID

For a mock implementation, switching runs must actually switch the displayed dates and ranking data. Do not add a decorative selector that does nothing.

## Phase 6 — Real data and Trophy SDK (do not activate without credentials)

Do not connect the Trophy backend automatically. First complete the mock-data UI.

If I later provide a Trophy API key and ask for backend integration:
1. Install `@trophyso/node` on the server side only.
2. Read the API key from an environment variable such as `TROPHY_API_KEY`.
3. Never expose the key in browser/client bundles or commit `.env` files.
4. Fetch leaderboard data server-side.
5. Transform the response into the documented `LeaderboardCard` props.
6. Handle loading, empty, and error states.
7. Add `.env.example` with a placeholder only, never a real secret.

Trophy's documented SDK example uses:

```js
import { TrophyApiClient } from "@trophyso/node";

const trophy = new TrophyApiClient({
  apiKey: process.env.TROPHY_API_KEY,
});

const response = await trophy.leaderboards.get("weekly-words", {
  offset: 0,
  limit: 10,
  run: "2025-01-15",
});
```

Do not assume the sample leaderboard ID exists in my Trophy account. Treat it as a placeholder.

## Phase 7 — Verify

1. Run the existing project's lint/typecheck/build commands where available.
2. Start the development server using the project's existing script.
3. Verify the page renders without console errors.
4. Test top-three podium, ranking rows, current-user highlight, long names, zero/large values, and mobile layout.
5. Confirm no unrelated route or component was broken.
6. If you cannot run a command, state exactly why. Never claim tests passed unless they were actually run.

## Final response

When finished, tell me:
- Which files were added or changed.
- Where the leaderboard appears.
- Which command installed the component.
- Whether it currently uses mock data or real data.
- How to run and test it.
- Any remaining setup needed.

Work incrementally. Inspect first, preserve the existing project, and ask before making broad design or navigation changes.
