# DomeGallery · JavaScript + CSS

A standalone React implementation of the React Bits DomeGallery interaction: a 3D curved image field that can be dragged to rotate, coasts with inertia, and opens selected images in a viewer.

The package includes a small Vite demo and a Claude Code prompt for integrating DomeGallery into an existing project while reusing its current DriftWall image collection.

## Run the demo

```bash
npm install
npm run dev
```

Open the local URL printed by Vite. The demo uses the sample image URLs defined in `src/components/DomeGallery.jsx`. When integrating into your own site, pass your existing image array through the `images` prop.

## Add it to an existing project

Copy these two files into your React project:

- `src/components/DomeGallery.jsx`
- `src/components/DomeGallery.css`

The component uses React hooks and native pointer events. It does **not** require `@use-gesture/react` or any animation package.

```jsx
import DomeGallery from './components/DomeGallery';

export default function App() {
  return (
    <div style={{ width: '100%', height: '100vh' }}>
      <DomeGallery />
    </div>
  );
}
```

Pass the same image references used by DriftWall:

```jsx
const images = [
  { src: '/images/photo-01.jpg', alt: 'Community event' },
  { src: '/images/photo-02.jpg', alt: 'Volunteers' }
];

<DomeGallery images={images} />
```

## Props

| Prop | Type | Default | Description |
|---|---|---:|---|
| `images` | `string[] \| { src: string; alt?: string }[]` | Built-in sample images | Image URLs or image objects. |
| `fit` | `number` | `0.5` | Dome radius sizing factor. |
| `fitBasis` | `'auto' \| 'min' \| 'max' \| 'width' \| 'height'` | `'auto'` | Container dimension used to size the dome. |
| `minRadius` | `number` | `600` | Minimum dome radius in pixels. |
| `maxRadius` | `number` | `Infinity` | Maximum dome radius in pixels. |
| `padFactor` | `number` | `0.25` | Viewer padding as a fraction of the smaller container dimension. |
| `overlayBlurColor` | `string` | `'#120f17'` | Background and edge-vignette color. |
| `maxVerticalRotationDeg` | `number` | `5` | Maximum vertical tilt in degrees. |
| `dragSensitivity` | `number` | `20` | Pointer distance per degree of rotation. Lower is more sensitive. |
| `enlargeTransitionMs` | `number` | `300` | Image viewer transition duration. |
| `segments` | `number` | `35` | Number of horizontal dome columns. |
| `dragDampening` | `number` | `0.8` | Inertia tuning from 0 (short coast) to 1 (longer coast). |
| `openedImageWidth` | `string` | `'400px'` | Enlarged image viewer width. |
| `openedImageHeight` | `string` | `'400px'` | Enlarged image viewer height. |
| `imageBorderRadius` | `string` | `'30px'` | Tile corner radius. |
| `openedImageBorderRadius` | `string` | `'30px'` | Enlarged image corner radius. |
| `grayscale` | `boolean` | `true` | Apply grayscale to the tiles and enlarged image. |
| `className` | `string` | `''` | Additional root class. |

## Claude Code integration prompt

Open `CLAUDE_CODE_PROMPT.md` and paste its contents into Claude Code after opening your existing project folder. It instructs Claude to find and reuse the same DriftWall images and integrate this component without generating or duplicating image assets.

## Source and attribution

The component follows the React Bits DomeGallery design and API. Reference: [React Bits DomeGallery](https://reactbits.dev/components/dome-gallery) and [the JS-CSS registry item](https://reactbits.dev/r/DomeGallery-JS-CSS.json). This packaged implementation uses native pointer events in place of the registry's `@use-gesture/react` dependency.
