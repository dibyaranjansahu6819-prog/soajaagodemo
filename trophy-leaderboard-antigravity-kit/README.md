# Trophy Leaderboard Card — Antigravity Integration Kit

This package helps Antigravity integrate Trophy's open-source React Leaderboard Card into an existing React or Next.js project.

Official documentation:
https://ui.trophy.so/docs/components/leaderboard-card

## What is included

- `PROMPT.md`: paste this into Antigravity after opening your existing project.
- `examples/LeaderboardExample.jsx`: a working example using local mock data.
- `examples/leaderboard-data.js`: sample ranking data in the documented shape.
- `INTEGRATION_NOTES.md`: installation, integration, styling, testing, and backend guidance.

## Important

This kit is an integration guide and starter code, not a prebuilt copy of Trophy's component source. Antigravity should install the component from Trophy's official CLI in your project, or follow the official manual installation instructions if the CLI is incompatible.

Do not paste a Trophy API key into frontend code. For the first implementation, use mock data. Add a real backend or Trophy SDK only when requested and configured.

## Quick start

1. Open your existing website project in Antigravity.
2. Extract this ZIP somewhere easy to access.
3. Open `PROMPT.md`, copy its full contents, and paste it into Antigravity.
4. If Antigravity asks for the starter files, point it to this extracted folder.
5. Review the diff before accepting changes.
6. Run the project's existing development command and test the page.

The component installation command documented by Trophy is:

```bash
npx shadcn@latest add https://ui.trophy.so/leaderboard-card
```

The documented import is:

```jsx
import { LeaderboardCard } from "@/components/ui/leaderboard-card";
```
