import { useCallback, useEffect, useRef, useState } from 'react';
import { Pause, Play } from 'lucide-react';
import './FocusStackSlider.css';

/**
 * FocusStackSlider — hero event poster carousel.
 * One sharp poster in focus; the previous / next posters sit smaller, blurred
 * and faded behind it. Every `interval` ms the focused poster eases back-left
 * while the next one scales forward into focus. No arrows: navigation is by
 * auto-play, clicking a side poster, swiping, or ← / → keys. A metallic orange
 * pause button underneath stops / resumes auto-play (with a progress ring).
 *
 * Controlled: the parent owns `activeIndex` so the hero headline, description
 * and event card stay in sync with the poster.
 */

export interface FocusStackSlide {
  id: string | number;
  title: string;
  image: string;
  status?: string;
  venue?: string;
  category?: string;
}

export interface FocusStackSliderProps {
  slides: FocusStackSlide[];
  activeIndex: number;
  onSlideChange: (index: number) => void;
  /** Auto-advance interval in ms (default 5000). */
  interval?: number;
  className?: string;
}

const RING_R = 30;
const RING_C = 2 * Math.PI * RING_R;

export default function FocusStackSlider({
  slides,
  activeIndex,
  onSlideChange,
  interval = 5000,
  className = '',
}: FocusStackSliderProps) {
  const [paused, setPaused] = useState(false);
  const ringRef = useRef<SVGCircleElement>(null);
  const elapsed = useRef(0);
  const swipeX = useRef<number | null>(null);
  const n = slides.length;

  const go = useCallback(
    (i: number) => {
      elapsed.current = 0;
      onSlideChange(((i % n) + n) % n);
    },
    [n, onSlideChange]
  );

  // Restart the countdown whenever the slide changes (auto or manual)
  useEffect(() => {
    elapsed.current = 0;
  }, [activeIndex]);

  // Auto-play clock: accumulates only while playing, so Pause → Play resumes where it left off
  useEffect(() => {
    if (n <= 1) return;
    let frame = 0;
    let last = performance.now();
    const tick = (now: number) => {
      const dt = now - last;
      last = now;
      if (!paused && document.visibilityState === 'visible') {
        elapsed.current += dt;
        if (elapsed.current >= interval) {
          elapsed.current = 0;
          onSlideChange((activeIndex + 1) % n);
        }
      }
      if (ringRef.current) {
        const p = Math.min(1, elapsed.current / interval);
        ringRef.current.style.strokeDashoffset = String(RING_C * (1 - p));
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [activeIndex, interval, n, onSlideChange, paused]);

  const posOf = (i: number) => {
    let d = i - activeIndex;
    if (d > n / 2) d -= n;
    if (d < -n / 2) d += n;
    return d; // 0 = focus, -1 = prev (left), 1 = next (right), others hidden
  };

  return (
    <div
      className={`fstack ${className}`.trim()}
      role="region"
      aria-roledescription="carousel"
      aria-label="Featured events"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'ArrowRight') go(activeIndex + 1);
        if (e.key === 'ArrowLeft') go(activeIndex - 1);
      }}
      onPointerDown={(e) => {
        swipeX.current = e.clientX;
      }}
      onPointerUp={(e) => {
        if (swipeX.current === null) return;
        const dx = e.clientX - swipeX.current;
        swipeX.current = null;
        if (Math.abs(dx) > 40) go(activeIndex + (dx < 0 ? 1 : -1));
      }}
    >
      <div className="fstack__stage">
        {slides.map((s, i) => {
          const pos = posOf(i);
          const state = pos === 0 ? 'focus' : pos === -1 ? 'prev' : pos === 1 ? 'next' : pos < 0 ? 'far-prev' : 'far-next';
          return (
            <button
              key={s.id}
              type="button"
              className="fstack__card"
              data-state={state}
              data-status={s.status?.toLowerCase()}
              tabIndex={pos === 0 ? 0 : -1}
              aria-hidden={Math.abs(pos) > 1}
              aria-label={pos === 0 ? `${s.title} (current)` : `Show ${s.title}`}
              onClick={() => pos !== 0 && go(i)}
            >
              <img src={s.image} alt="" draggable={false} loading={Math.abs(pos) <= 1 ? 'eager' : 'lazy'} fetchPriority={pos === 0 ? 'high' : 'auto'} decoding={pos === 0 ? 'sync' : 'async'} />
              <span className="fstack__shade" aria-hidden="true" />
              {s.status && (
                <span className={`fstack__badge is-${s.status.toLowerCase()}`}>
                  {s.status === 'LIVE' && <span className="fstack__live-dot" />}
                  {s.status}
                </span>
              )}
              <span className="fstack__info">
                {s.category && <span className="fstack__cat">{s.category}</span>}
                <span className="fstack__title">{s.title}</span>
                {s.venue && <span className="fstack__venue">{s.venue}</span>}
              </span>
            </button>
          );
        })}
      </div>

      <div className="fstack__controls">
        <button
          type="button"
          className={`fstack__pause${paused ? ' is-paused' : ''}`}
          onClick={() => setPaused((p) => !p)}
          aria-pressed={paused}
          aria-label={paused ? 'Resume auto-slide' : 'Pause auto-slide'}
          title={paused ? 'Resume auto-slide' : 'Pause auto-slide'}
        >
          <svg className="fstack__ring" viewBox="0 0 68 68" aria-hidden="true">
            <circle className="fstack__ring-track" cx="34" cy="34" r={RING_R} />
            <circle
              ref={ringRef}
              className="fstack__ring-fill"
              cx="34"
              cy="34"
              r={RING_R}
              strokeDasharray={RING_C}
              strokeDashoffset={RING_C}
            />
          </svg>
          <span className="fstack__pause-face">
            {paused ? <Play size={18} fill="currentColor" strokeWidth={0} /> : <Pause size={18} fill="currentColor" strokeWidth={0} />}
          </span>
        </button>
        <span className="fstack__count" aria-live="polite">
          {String(activeIndex + 1).padStart(2, '0')} / {String(n).padStart(2, '0')}
        </span>
      </div>
    </div>
  );
}
