# Kinetic Image Grid Background

A ready-to-run landing-page demo that replaces moving geometric shapes with a floating collage of image tiles, powered by GSAP.

## Included features

- [x] Up to 60 image elements on desktop.
- [x] Random positions and rotations.
- [x] Random staggered entrance animations.
- [x] Continuous floating movement.
- [x] Different animation speeds for different images.
- [x] Only 20 images on smaller screens to reduce clutter.

It also includes a dark readability overlay, responsive tile sizing, reduced-motion accessibility support, and automatic rebuilding when the viewport crosses the mobile breakpoint.

## Run it

1. Extract the ZIP.
2. Open the `kinetic-image-grid` folder in VS Code.
3. Run `index.html` with the VS Code Live Server extension, or use any local static web server.
4. Keep an internet connection available because GSAP is loaded from jsDelivr in `index.html`.

You can open `index.html` directly for a quick preview, but a local server is recommended.

## Add your own images

1. Put your photos in `assets/images/`. WebP or compressed JPG files are recommended.
2. Open `js/app.js`.
3. Replace the sample paths in `IMAGE_POOL` with your file paths. For example:

```js
const IMAGE_POOL = [
  "./assets/images/photo-01.webp",
  "./assets/images/photo-02.webp",
  "./assets/images/photo-03.webp"
];
```

You do not need 60 unique files. The script repeats the image paths in `IMAGE_POOL` until it creates 60 desktop tiles or 20 mobile tiles. Add more unique paths for more variety.

## Use it in an existing landing page

Copy these into your project:

- `css/styles.css` (copy the `.image-bg`, `.item`, and relevant overlay styles)
- `js/app.js`
- `assets/images/`

Add this element immediately after the opening `<body>` tag, before your page content:

```html
<div class="image-bg" aria-hidden="true"></div>
```

Make sure your foreground content has a higher stacking order, for example:

```css
.page-content {
  position: relative;
  z-index: 3;
}
```

Load GSAP before `js/app.js`:

```html
<script src="https://cdn.jsdelivr.net/npm/gsap@3.13.0/dist/gsap.min.js"></script>
<script src="./js/app.js"></script>
```

If your project already has a GSAP installation, you can load it through your existing setup instead of adding the CDN script.

## Main settings

At the top of `js/app.js`:

```js
const DESKTOP_IMAGE_COUNT = 60;
const MOBILE_IMAGE_COUNT = 20;
```

Change these values to adjust the number of tiles. The mobile breakpoint is 767px.

## Notes

- The included SVGs are visual placeholders so the demo runs immediately. Replace them with your own photography or graphics for the final landing page.
- Keep images reasonably small. Large image files can slow down the page, especially with 60 tiles.
- The animation respects the visitor's `prefers-reduced-motion` setting.
