# Our Impact — Visual Style Specification

## Overall look
Minimal, editorial, premium, white-on-white presentation. The design relies on typography, spacing, fine borders, and subtle pastel outline watermarks rather than colourful surfaces.

## Header
- Heading: `Our Impact`, deep navy, high-contrast display serif.
- Live status: pale mint pill, small green dot, `Live Data` text.
- Supporting line: italic serif, deep navy, aligned to the right on desktop, preceded by a fine vertical divider.
- White background throughout.

## Five-card row
- Desktop: five equal cards across.
- Card fill: `#FFFFFF`.
- Border: `1px solid #E9EDF1` (very subtle).
- Radius: `32px` target; acceptable range `28–36px`.
- Shadow: `0 14px 28px rgba(12, 31, 51, 0.08)` or similarly soft.
- Padding: approximately `36–40px` desktop, adapted responsively.
- Content alignment: left.
- Icon watermark: upper-right, approximately `120px`, outline SVG, pale tint, opacity `0.35–0.45`, no tile or badge.
- Metric: Didone Room, near-black navy, large, high-contrast, upright.
- Label: dark blue, upright, medium-bold and clear, title case.
- Action: Caribbean green, bold, with a small right arrow.

## Colour tokens

| Token | Value | Use |
|---|---|---|
| `--impact-bg` | `#FFFFFF` | Section and card background |
| `--impact-ink` | `#071629` | Heading and metric values |
| `--impact-label` | `#123D78` | Card labels |
| `--impact-link` | `#10B88A` | Action links and arrows |
| `--impact-live-bg` | `#E8F8F2` | Live Data pill |
| `--impact-live-ink` | `#079A73` | Live dot and pill text |
| `--impact-border` | `#E9EDF1` | Card border |
| `--icon-people` | `#B9D9F7` | People watermark |
| `--icon-trees` | `#D5F1BF` | Trees watermark |
| `--icon-volunteers` | `#F9DDBB` | Volunteers watermark |
| `--icon-missions` | `#E5D8FA` | Missions watermark |
| `--icon-donors` | `#F5C9D0` | Donors watermark |

## Typography
- Numerals: `Didone Room`, or a close available Didone-style serif fallback.
- Heading: matching display serif.
- Labels: upright, medium-bold, dark blue, title case. No italics, no all-caps, no script font.
- Supporting sentence: italic serif.
- Links: bold, Caribbean green.

## Icon lightness
Use outline SVGs, not emoji glyphs. Apply about `35–45%` opacity to pastel strokes. If the library's stroke is still too strong, lower opacity; if it nearly disappears on the actual display, increase slightly but keep it subtle. No dark icon backgrounds, icon tiles, gradients, or solid saturated fills.

## Responsive behaviour
- Desktop: five cards in a single row with consistent dimensions.
- Tablet: three cards followed by two, or a balanced two-column grid depending on available width.
- Mobile: one column or a site-consistent horizontal card scroller. Maintain comfortable padding, readable numbers, and no clipped content.


## GSAP draggable carousel behaviour

The five statistic cards retain the five-across desktop composition shown in the reference. The same row becomes a horizontal, touch-friendly carousel at narrower breakpoints where the cards overflow.

- Viewport: clipped horizontal mask; track: one flex row with a consistent gap.
- Desktop: five equal cards visible whenever the available width permits.
- Tablet: approximately three cards visible; remaining cards can be dragged.
- Mobile: one card plus a restrained preview of the next card; swipe/drag with snap.
- Drag physics: GSAP Draggable + InertiaPlugin, `type: "x"`, `inertia: true`, `edgeResistance: 0.85`.
- Bounds: `minX: -maxScroll`, `maxX: 0`.
- Snap: nearest card step, clamped to the final valid track position.
- Keep vertical touch scrolling enabled and card links clickable.
- Add keyboard left/right navigation and subtle previous/next controls only when overflow exists.
- No autoplay. The user controls the carousel.
- Reduced motion: disable momentum and shorten or remove button-slide easing while keeping drag and snap.

Implementation reference: `spec/gsap-draggable-carousel.js` and `spec/gsap-draggable-carousel.css`.
