'use client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, X, Images, CalendarDays } from 'lucide-react';
import PublicNavbar from '../components/landing/PublicNavbar';
import { galleryByYear, type GalleryItem } from '../data/galleryData';
import { useGallery } from '../lib/publicData';
import './GalleryPage.css';

/**
 * /gallery — full Submission Gallery, year-wise: pick a year, then an event type.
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
  const { data: photos } = useGallery();
  const years = useMemo(() => galleryByYear((photos as GalleryItem[]).filter((p) => (p as { placement?: string }).placement !== 'dome')), [photos]);
  const [year, setYear] = useState(0);
  // the photos arrive after the first render: pick the newest year once they do
  useEffect(() => {
    if (years.length && !years.some((y) => y.year === year)) setYear(years[0].year);
  }, [years, year]);
  const [type, setType] = useState<string>('all');
  const [open, setOpen] = useState<number | null>(null);

  // New page → start at the top (router keeps the previous scroll position)
  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  const yearData = years.find((y) => y.year === year) ?? years[0];
  const list = useMemo(
    () => (yearData ? yearData.items.filter((it) => type === 'all' || it.category === type) : []),
    [yearData, type]
  );

  const close = useCallback(() => setOpen(null), []);
  const step = useCallback(
    (d: number) => setOpen((o) => (o === null ? o : (o + d + list.length) % list.length)),
    [list.length]
  );

  useEffect(() => {
    if (open === null) return;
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

  const current = open !== null ? list[open] : null;
  const total = years.reduce((s, y) => s + y.items.length, 0);

  return (
    <div className="gallery-page">
      <PublicNavbar />

      <header className="gp-hero">
        <div className="container">
          <span className="gp-eyebrow">
            <Images size={16} /> Submission Gallery
          </span>
          <h1>Every year, every moment.</h1>
          <p>
            {total} photographs across {years.length} years. Choose a year, then an event type, and click any photo to
            view it up close.
          </p>
          <nav className="gp-years" aria-label="Choose year">
            {years.map((y) => (
              <button
                key={y.year}
                type="button"
                className={y.year === year ? 'is-on' : ''}
                aria-pressed={y.year === year}
                onClick={() => {
                  setYear(y.year);
                  setType('all');
                }}
              >
                <CalendarDays size={15} /> {y.year}
                <em>{y.items.length}</em>
              </button>
            ))}
          </nav>
        </div>
      </header>

      <main className="container gp-main">
        {yearData && (
          <section className="gp-event" key={`${year}-${type}`}>
            <div className="gp-event__head">
              <h2>
                {year} · {type === 'all' ? 'All events' : type}
              </h2>
              <span>
                {list.length} photo{list.length === 1 ? '' : 's'}
              </span>
            </div>
            <div className="gp-types" role="tablist" aria-label="Event type">
              <button type="button" role="tab" aria-selected={type === 'all'} className={type === 'all' ? 'is-on' : ''} onClick={() => setType('all')}>
                All <em>{yearData.items.length}</em>
              </button>
              {yearData.types.map((t) => (
                <button
                  key={t.type}
                  type="button"
                  role="tab"
                  aria-selected={type === t.type}
                  className={type === t.type ? 'is-on' : ''}
                  onClick={() => setType(t.type)}
                >
                  {t.type} <em>{t.count}</em>
                </button>
              ))}
            </div>
            <div className="gp-grid">
              {list.map((item, i) => (
                <MagicTile key={item.image} item={item} onOpen={() => setOpen(i)} />
              ))}
            </div>
          </section>
        )}
      </main>

      {current && open !== null && (
        <div className="gp-lightbox" role="dialog" aria-modal="true" aria-label={current.title} onClick={close}>
          <figure className="gp-lightbox__figure" onClick={(e) => e.stopPropagation()}>
            <img key={current.image} src={current.image} alt={current.title} />
            <figcaption>
              <span className="gp-lightbox__event">
                {year} · {current.category}
              </span>
              <strong>{current.title.replace(/\s*#\d+$/, '')}</strong>
              <span>{current.description}</span>
              <em>
                {open + 1} / {list.length}
              </em>
            </figcaption>
            <button type="button" className="gp-lightbox__close" onClick={close} aria-label="Close">
              <X size={20} />
            </button>
          </figure>
          {list.length > 1 && (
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
