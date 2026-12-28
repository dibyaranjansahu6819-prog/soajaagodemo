// Based on the AI Toolkit by NinA AI Agency, https://www.nina-ai.nl/en/toolkit/carousels/boekenplank
// Ported to TypeScript + plain CSS (no Tailwind) for SOA JAAGO.
import type { KeyboardEvent, ReactNode } from 'react';
import './Bookshelf.css';

export interface ShelfBook {
  id: string;
  title: string;
  sub: string;
  spine: string;
  lightSpine?: boolean;
  cover: string;
}

const SPINE = 42; // spine width (px)
const OPEN = 160; // front-cover width when a book is open
const GAP = 3;

/**
 * Bookshelf carousel: spines on a shelf; the chosen book turns open to its front cover
 * and its neighbours slide along. One book is always open. ←/→, Home/End move between books.
 */
export default function Bookshelf({
  books,
  active,
  onChange,
  label = 'Bookshelf',
  children,
}: {
  books: ShelfBook[];
  active: number;
  onChange: (i: number) => void;
  label?: string;
  /** shown under the title of the open book (e.g. an "Open guide" button) */
  children?: ReactNode;
}) {
  if (!books.length) {
    return <div className="bs" role="region" aria-label={label}>No books available yet.</div>;
  }

  const max = books.length - 1;
  const selected = Math.max(0, Math.min(active, max));
  const book = books[selected]!;
  const centre = selected * (SPINE + GAP) + OPEN / 2;
  const go = (i: number) => onChange(Math.min(max, Math.max(0, i)));

  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const to: Record<string, number> = { ArrowLeft: selected - 1, ArrowRight: selected + 1, Home: 0, End: max };
    if (to[e.key] === undefined) return;
    e.preventDefault();
    go(to[e.key]);
  };

  return (
    <div className="bs" role="region" aria-roledescription="carousel" aria-label={label} tabIndex={0} onKeyDown={onKey}>
      <div className="bs-stage">
        <div className="bs-shelf" aria-hidden="true" />
        <div className="bs-row" style={{ gap: GAP, transform: `translateX(${-centre}px)` }}>
          {books.map((b, i) => {
            const open = i === selected;
            return (
              <button
                key={b.id}
                type="button"
                tabIndex={-1}
                className={`bs-book${open ? ' is-open' : ''}`}
                aria-label={`${b.title}, ${b.sub}`}
                aria-current={open ? 'true' : undefined}
                onClick={() => go(i)}
                style={{ width: open ? OPEN : SPINE }}
              >
                <span className="bs-lift">
                  <span className="bs-block" style={{ width: SPINE }}>
                    <span className="bs-spine" style={{ backgroundColor: b.spine, color: b.lightSpine ? '#1c1917' : '#fff' }}>
                      <span className="bs-spine__rule is-top" />
                      <span className="bs-spine__rule is-bottom" />
                      <span className="bs-spine__title">{b.title}</span>
                      <span className="bs-spine__num">{String(i + 1).padStart(2, '0')}</span>
                    </span>
                    <span className="bs-cover" style={{ width: OPEN }}>
                      <img loading="lazy" decoding="async" src={b.cover} alt="" draggable={false} />
                      <span className="bs-cover__shade" />
                      <span className="bs-cover__title">
                        <small>{b.sub}</small>
                        {b.title}
                      </span>
                      <span className="bs-cover__hinge" />
                    </span>
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="bs-caption" aria-live="polite">
        <p className="bs-caption__title">{book.title}</p>
        <p className="bs-caption__sub">
          {book.sub} / {String(books.length).padStart(2, '0')}
        </p>
        {children}
      </div>

      <div className="bs-nav">
        <button type="button" aria-label="Previous book" onClick={() => go(selected - 1)} disabled={selected === 0}>
          ←
        </button>
        <span>
          {String(selected + 1).padStart(2, '0')} / {String(books.length).padStart(2, '0')}
        </span>
        <button type="button" aria-label="Next book" onClick={() => go(selected + 1)} disabled={selected === max}>
          →
        </button>
      </div>
    </div>
  );
}
