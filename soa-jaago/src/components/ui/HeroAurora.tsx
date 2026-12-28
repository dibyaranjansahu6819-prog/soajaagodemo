import './HeroAurora.css';

/**
 * HeroAurora: the hero's soft aurora mesh. Three large, heavily blurred blobs (pale blue, lavender and a hint of
 * warm peach) drift slowly over 20–30 s, so the hero's white space feels alive without any hard dots or lines
 * competing with the text.
 *
 * Pure CSS: each blob is blurred once and then only moved by the compositor (transform), so it costs almost
 * nothing. It renders no content and is hidden from assistive technology.
 */
export default function HeroAurora() {
  return (
    <div className="hero-aurora" aria-hidden="true">
      <span className="hero-aurora__blob hero-aurora__blob--blue" />
      <span className="hero-aurora__blob hero-aurora__blob--lavender" />
      <span className="hero-aurora__blob hero-aurora__blob--peach" />
    </div>
  );
}
