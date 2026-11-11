import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, X, Images } from 'lucide-react';
import PublicNavbar from '../components/landing/PublicNavbar';
import { groupGalleryByEvent, type GalleryItem } from '../data/galleryData';
import './GalleryPage.css';

/**
 * /gallery — full Submission Gallery, grouped event-wise.
 * Each event heading is followed by its photos. Tiles use a Magic-Bento hover
 * (cursor spotlight, glowing border, slight tilt + magnetism, click ripple).
 * Clicking a photo opens a focused lightbox (←/→ within the event, Esc to close).
 */

function MagicTile({ item, onOpen }: { item: GalleryItem; onOpen: () => void }) {
  const ref = useRef<HTMLButtonElement>(null);

  const onMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    const el = ref.current;
    if (!el || e.pointerType === 'touch') return;
    const r = el.getBoundingClientRect();
    const x = e.clientX - r.left;
    const y = e.clientY - r.top;
    const nx = x / r.width - 0.5;
    const ny = y / r.height - 0.5;
    el.style.setProperty('--mx', `${x}px`);
    el.style.setProperty('--my', `${y}px`);
    el.style.setProperty('--rx', `${(-ny * 8).toFixed(2)}deg`);
    el.style.setProperty('--ry', `${(nx * 8).toFixed(2)}deg`);
    el.style.setProperty('--tx', `${(nx * 6).toFixed(1)}px`);
    el.style.setProperty('--ty', `${(ny * 6).toFixed(1)}px`);
  };

  const onLeave = () => {
    const el = ref.current;
    if (!el) return;
    ['--rx', '--ry'].forEach((v) => el.style.setProperty(v, '0deg'));
    ['--tx', '--ty'].forEach((v) => el.style.setProperty(v, '0px'));
  };

  const onClick = (e: React.MouseEvent<HTMLButtonElement>) => {
    const el = ref.current;
    if (el) {
      const r = el.getBoundingClientRect();
      const ripple = document.createElement('span');
      ripple.className = 'gp-tile__ripple';
      ripple.style.left = `${e.clientX - r.left}px`;
      ripple.style.top = `${e.clientY - r.top}px`;
      el.appendChild(ripple);
      setTimeout(() => ripple.remove(), 650);
    }
    onOpen();
  };

  return (
    <button
      ref={ref}
      type="button"
      className="gp-tile"
      onPointerMove={onMove}
      onPointerLeave={onLeave}
      onClick={onClick}
      aria-label={`Open ${item.title}`}
    >
      <img src={item.image} alt={item.title} loading="lazy" />
      <span className="gp-tile__spot" aria-hidden="true" />
      <span className="gp-tile__caption">
        <strong>{item.title.replace(/\s*#\d+$/, '')}</strong>
        <span>{item.description}</span>
      </span>
    </button>
  );
}

export default function GalleryPage() {
  const groups = useMemo(() => groupGalleryByEvent(), []);
  const [open, setOpen] = useState<{ g: number; i: number } | null>(null);

  // New page → start at the top (router keeps the previous scroll position)
  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  const close = useCallback(() => setOpen(null), []);
  const step = useCallback(
    (d: number) =>
      setOpen((o) => {
        if (!o) return o;
        const len = groups[o.g].items.length;
        return { g: o.g, i: (o.i + d + len) % len };
      }),
    [groups]
  );

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close();
      if (e.key === 'ArrowRight') step(1);
      if (e.key === 'ArrowLeft') step(-1);
    };
    window.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [open, close, step]);

  const current = open ? groups[open.g].items[open.i] : null;
  const total = groups.reduce((s, g) => s + g.items.length, 0);

  return (
    <div className="gallery-page">
      <PublicNavbar />

      <header className="gp-hero">
        <div className="container">
          <span className="gp-eyebrow">
            <Images size={16} /> Submission Gallery
          </span>
          <h1>Every event, every moment.</h1>
          <p>
            {total} photographs from {groups.length} event collections. Hover to explore, click any photo to view it up
            close.
          </p>
          <nav className="gp-jump" aria-label="Jump to event">
            {groups.map((g, gi) => (
              <a key={g.event} href={`#event-${gi}`}>
                {g.event} <em>{g.items.length}</em>
              </a>
            ))}
          </nav>
        </div>
      </header>

      <main className="container gp-main">
        {groups.map((g, gi) => (
          <section key={g.event} id={`event-${gi}`} className="gp-event">
            <div className="gp-event__head">
              <h2>{g.event}</h2>
              <span>
                {g.items.length} photo{g.items.length === 1 ? '' : 's'}
              </span>
            </div>
            <div className="gp-grid">
              {g.items.map((item, i) => (
                <MagicTile key={item.image} item={item} onOpen={() => setOpen({ g: gi, i })} />
              ))}
            </div>
          </section>
        ))}
      </main>

      {current && open && (
        <div className="gp-lightbox" role="dialog" aria-modal="true" aria-label={current.title} onClick={close}>
          <figure className="gp-lightbox__figure" onClick={(e) => e.stopPropagation()}>
            <img key={current.image} src={current.image} alt={current.title} />
            <figcaption>
              <span className="gp-lightbox__event">{groups[open.g].event}</span>
              <strong>{current.title.replace(/\s*#\d+$/, '')}</strong>
              <span>{current.description}</span>
              <em>
                {open.i + 1} / {groups[open.g].items.length}
              </em>
            </figcaption>
            <button type="button" className="gp-lightbox__close" onClick={close} aria-label="Close">
              <X size={20} />
            </button>
          </figure>
          {groups[open.g].items.length > 1 && (
            <>
              <button
                type="button"
                className="gp-lightbox__nav is-prev"
                onClick={(e) => {
                  e.stopPropagation();
                  step(-1);
                }}
                aria-label="Previous photo"
              >
                <ChevronLeft size={26} />
              </button>
              <button
                type="button"
                className="gp-lightbox__nav is-next"
                onClick={(e) => {
                  e.stopPropagation();
                  step(1);
                }}
                aria-label="Next photo"
              >
                <ChevronRight size={26} />
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
}
