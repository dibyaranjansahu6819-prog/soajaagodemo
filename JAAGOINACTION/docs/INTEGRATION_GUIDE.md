# Integration guide

## Vite / Create React App

Install mapping dependencies:

```bash
npm install leaflet react-leaflet
```

Copy the components and data files into your `src` tree. Import the Leaflet stylesheet exactly once near your application entry point:

```js
import 'leaflet/dist/leaflet.css';
```

Then render the section:

```jsx
import JaagoImpactSection from './components/JaagoImpactSection';

export default function ImpactPage() {
  return <JaagoImpactSection />;
}
```

The main component uses the PillNav tabs inside the section. Do not add another `PillNav` unless you want a separate global navigation bar.

## Next.js App Router

The interactive modules use hooks and browser APIs. Add `'use client';` at the top of `JaagoImpactSection.jsx`, `ImpactMap.jsx`, `MagicBento.jsx`, and `PillNav.jsx` (PillNav already carries the directive). For a Leaflet SSR-safe load, dynamically import the map module from the client component:

```jsx
import dynamic from 'next/dynamic';
const ImpactMap = dynamic(() => import('./ImpactMap.jsx'), { ssr: false });
```

Adjust relative paths to the project's conventions.

## Connect real data

Replace the sample array in `src/data/initiatives.js` with an API call or a Supabase query returning this shape:

```ts
type Initiative = {
  id: string;
  title: string;
  pillar: 'education' | 'environment' | 'health' | 'rural' | 'community' | 'arts';
  location: string;
  lat: number;
  lng: number;
  description: string;
};
```

Validate `lat` and `lng` before passing records to Leaflet. Only publish approved location coordinates and programme descriptions.
