# JAAGO UI Change — QA Checklist

## Hero typewriter
- [ ] Exact heading: Small acts. A bigger tomorrow.
- [ ] Characters appear sequentially, not word-by-word or all at once.
- [ ] `bigger` remains blue while it is being typed and after it finishes.
- [ ] Cursor blinks at the end of the headline.
- [ ] Typing runs once on initial appearance; rerenders do not restart it.
- [ ] Reduced-motion preference displays the full heading immediately.
- [ ] No layout jump, clipped text, or horizontal overflow at desktop/mobile widths.
- [ ] Animation is cleaned up on component unmount.

## Featured Event Card electric border
- [ ] Border follows the card's exact outer dimensions.
- [ ] Border radius matches the card.
- [ ] No electric line, glow, SVG, or canvas spills outside the card.
- [ ] Border stays aligned when the card resizes.
- [ ] Text and metadata remain visible and clickable.
- [ ] Card size, padding, and layout are unchanged.
- [ ] Electric effect remains visible and is not removed.

## Regression checks
- [ ] Navbar unchanged.
- [ ] SOS ticker unchanged.
- [ ] Hero description, badges, and CTA buttons unchanged.
- [ ] Event carousel unchanged.
- [ ] Demo Mode button unchanged.
- [ ] Build/lint/type checks pass, or pre-existing failures are documented.
