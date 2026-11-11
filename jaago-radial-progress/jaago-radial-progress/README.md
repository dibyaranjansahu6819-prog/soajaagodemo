# JAAGO Segmented Radial Progress

A React + TypeScript radial score ring based on the supplied reference: pale background, 48 rounded segments, grey inactive track, blue-to-cyan active segments, and a navy score centered above `/ maxScore`.

## Files
- `JaagoRadialProgress.tsx` — reusable component
- `JaagoRadialProgress.css` — styling
- `ANTIGRAVITY_PROMPT.md` — integration prompt

## Usage

```tsx
import JaagoRadialProgress from "./JaagoRadialProgress";

<JaagoRadialProgress score={420} maxScore={500} size={240} />
```

Replace the example score with the real value from your application. The component calculates the active percentage and clamps out-of-range values.

Requires React and TypeScript. Import the CSS alongside the component. This package contains UI code and integration instructions, not database or Supabase integration.
