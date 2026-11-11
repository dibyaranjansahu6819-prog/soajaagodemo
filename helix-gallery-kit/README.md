# Perspective Helix Gallery

A lightweight 3D image helix for a landing-page hero. This is an independent implementation based on the supplied visual reference, built with CSS 3D transforms and vanilla JavaScript. It does **not** require Three.js, WebGL, GSAP, or Framer Motion.

## What's included

- 18 sample gallery items by default, with a hard cap of 20.
- Two-turn vertical helix layout. Change `turns` to alter the spiral density.
- Continuous, configurable auto-rotation.
- Pointer tilt and horizontal drag with momentum / friction.
- Depth-based focus: cards become brighter and more colorful toward the front.
- Lazy image decoding and native image loading hints.
- Optional video items that play only while hovered.
- Responsive card sizing and reduced-motion support.
- Standalone Vite demo plus a small React adapter.

## Run the demo

1. Extract the ZIP.
2. Open the extracted `helix-gallery-kit` folder in VS Code / Antigravity.
3. On Windows, double-click `run-local.bat`, or run these commands in the terminal:

   ```bash
   npm install
   npm run dev
   ```

4. Open the localhost URL printed by Vite.

You can also serve the folder with any static server because the gallery itself uses browser-native ES modules.

## Add your own images

Open `src/gallery.config.js`. The demo uses 18 files in `assets/images/` named `shot-01.svg` through `shot-18.svg`.

Recommended workflow:

1. Put your images in `assets/images/`.
2. Change each `src` in `galleryItems` to your filename, for example `/assets/images/jaago-01.webp`.
3. Keep 16–20 entries for the dense composition. The gallery automatically limits the list to `maxItems` (20 by default).

Use optimized WebP / AVIF images where possible. For a large hero, aim for roughly 150–350 KB per image and export close to the card's display dimensions rather than loading huge originals.

### Image item

```js
{
  type: 'image',
  src: '/assets/images/photo-01.webp',
  alt: 'People collaborating at an event',
  objectPosition: 'center'
}
```

### Video item

```js
{
  type: 'video',
  src: '/assets/video/short-loop.mp4',
  poster: '/assets/images/short-loop-poster.webp',
  alt: 'Short event clip'
}
```

Videos are muted, looped, and use `preload="none"`. With `playVideosOnHover: true`, they play only when their card is hovered. Keep hero clips short and compressed.

## Tune the motion

All settings live in `src/gallery.config.js`:

| Setting | Default | What it does |
|---|---:|---|
| `maxItems` | `20` | Maximum number of cards used |
| `rotationSpeed` | `7.5` | Auto-rotation speed in degrees per second. Set `0` to stop. |
| `turns` | `2` | Number of spiral turns |
| `verticalPitch` | `0.11` | Vertical spacing between neighboring cards as a fraction of card height |
| `radius` | `'auto'` | Ring radius, or a pixel value |
| `cardWidth` | `'auto'` | Card width, or a pixel value |
| `cardHeight` | `'auto'` | Card height, or a pixel value |
| `perspective` | `1300` | CSS perspective distance |
| `dragSensitivity` | `0.34` | Rotation response while dragging |
| `inertia` | `0.92` | Momentum decay. Higher values glide longer. |
| `pointerTilt` | `5` | Maximum pointer tilt in degrees |
| `grayscaleAtEdge` | `78` | Grayscale applied to cards at the edge / rear |
| `pauseOnHover` | `false` | Pause all motion while pointer is over the gallery |

For a slower cinematic background, try `rotationSpeed: 4`. For a faster showcase, try `10`.

## Use it in an existing vanilla JS page

Copy these files and keep the `assets/images` paths valid:

- `src/helix-gallery.js`
- `src/helix-gallery.css`
- `src/gallery.config.js` (or your own data file)
- Your images under `assets/images/`

Add a mount element behind your hero content:

```html
<section class="hero">
  <div id="hero-gallery" class="hero-gallery" aria-hidden="true"></div>
  <div class="hero-content">Your heading and CTA</div>
</section>
```

The hero container needs `position: relative; overflow: hidden; isolation: isolate;`. The gallery mount should be absolutely positioned with `inset: 0; z-index: 0;`, and your text should sit above it with a higher z-index. Import and instantiate the gallery:

```js
import HelixGallery from './src/helix-gallery.js';
import { galleryItems, galleryOptions } from './src/gallery.config.js';
import './src/helix-gallery.css';

const mount = document.querySelector('#hero-gallery');
new HelixGallery(mount, { ...galleryOptions, items: galleryItems });
```

## Use it in React

See `integrations/ReactHelixGallery.jsx` for the adapter. Import it and pass `items` plus `options`:

```jsx
<ReactHelixGallery items={galleryItems} options={galleryOptions} />
```

Keep those arrays / objects stable with module-level constants or `useMemo` so React does not recreate the gallery every render. The wrapper calls `destroy()` on unmount.

## Performance notes

- The 3D scene is CSS transforms, not a WebGL canvas.
- The animation loop updates one stage transform and lightweight focus values for at most 20 cards.
- The loop sleeps visually when the tab is hidden and respects `prefers-reduced-motion` by disabling auto-rotation.
- Use compressed local images. 18 uncompressed 4K images can still be heavy even when the animation is lightweight.
- Avoid adding large blur filters to every card. The included shadow and subtle edge shading are intentionally restrained.

## Notes

The Framer JavaScript URL supplied with the reference did not expose readable source through the available fetch path, so this ZIP is an original implementation of the described behavior and the supplied recording's two-band spiral look, not a copy of Framer's source.
