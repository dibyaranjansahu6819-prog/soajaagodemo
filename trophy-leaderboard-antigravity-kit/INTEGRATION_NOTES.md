# Integration notes

## 1. Official installation

Trophy documents this CLI command:

```bash
npx shadcn@latest add https://ui.trophy.so/leaderboard-card
```

Documented import:

```jsx
import { LeaderboardCard } from "@/components/ui/leaderboard-card";
```

The component is described as a React component built on shadcn/ui and Tailwind CSS. It combines a leaderboard podium and rankings list.

## 2. Documented props

| Prop | Purpose |
|---|---|
| `title` | Card heading |
| `fromDate` | Start date of leaderboard window |
| `toDate` | End date of leaderboard window |
| `podiumRankings` | Required top-three podium data |
| `rankings` | Required rankings list |
| `currentUserId` | Highlights the matching user |
| `runOptions` | Optional previous leaderboard runs |
| `selectedRunId` | Selected run option |
| `onRunChange` | Callback receiving selected run ID |

## 3. Ranking data shape

The documented example uses these fields:

```js
{
  userId: "u-1",
  userName: "Ava Example",
  rank: 1,
  value: 289400,
  byline: "Level 42 - Diamond",
  displayed: true
}
```

`byline` and `displayed` are shown in the documentation's rankings example. Keep data aligned with the actual installed component's TypeScript definitions/source if they differ.

## 4. Previous runs

A previous-run selector can be built with:

```jsx
const [selectedRunId, setSelectedRunId] = useState("this-week");

const runs = {
  "this-week": {
    fromDate: "2026-11-01",
    toDate: "2026-11-07",
    podiumRankings,
    rankings,
  },
  "last-week": {
    fromDate: "2026-10-25",
    toDate: "2026-10-31",
    podiumRankings: lastWeekPodiumRankings,
    rankings: lastWeekRankings,
  },
};

const selectedRun = runs[selectedRunId] ?? runs["this-week"];
```

Pass `selectedRun.fromDate`, `selectedRun.toDate`, `selectedRun.podiumRankings`, and `selectedRun.rankings` to the component, along with `runOptions`, `selectedRunId`, and `onRunChange`.

## 5. Trophy SDK

Trophy's docs show server-side fetching with `@trophyso/node`:

```bash
npm install @trophyso/node
```

```js
import { TrophyApiClient } from "@trophyso/node";

const trophy = new TrophyApiClient({
  apiKey: process.env.TROPHY_API_KEY,
});

const response = await trophy.leaderboards.get("YOUR_LEADERBOARD_ID", {
  offset: 0,
  limit: 10,
  run: "2025-01-15",
});
```

The leaderboard ID and run date above are examples, not credentials or guaranteed resources in your account. Transform the returned response to the component's props. Keep the API key server-side.

## 6. Official source

https://ui.trophy.so/docs/components/leaderboard-card
