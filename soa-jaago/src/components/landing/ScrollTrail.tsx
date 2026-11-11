import { useEffect, useRef, useState } from 'react';
import './ScrollTrail.css';

/**
 * JAAGO Trail — a slim progress rail on the right edge that maps the landing
 * page as a journey. Each stop lights up as you pass it and the final stop is
 * the +10 pledge reward, so visitors always know there is a payoff below.
 * Hidden on the hero (appears once you start scrolling) and on small screens.
 */
interface Stop {
  id: string;
  label: string;
  emoji: string;
}

const STOPS: Stop[] = [
  { id: 'live-impact', label: 'Our impact', emoji: '📊' },
  { id: 'impact-map', label: 'Where change happens', emoji: '📍' },
  { id: 'community', label: 'Trending ideas', emoji: '💬' },
  { id: 'missions', label: 'Join a mission', emoji: '🤝' },
  { id: 'hall-of-fame', label: 'Legends', emoji: '🏆' },
  { id: 'gallery', label: 'Gallery', emoji: '📸' },
  { id: 'pledge-donate', label: 'Claim +10 JAAGO Score', emoji: '🎁' },
];

export default function ScrollTrail() {
  const [active, setActive] = useState(-1);
  const [shown, setShown] = useState(false);
  const fillRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    let raf = 0;
    const update = () => {
      raf = 0;
      const els = STOPS.map((s) => document.getElementById(s.id));
      const first = els[0];
      const last = els[els.length - 1];
      if (!first || !last) return;

      const mid = window.innerHeight * 0.45;
      const firstTop = first.getBoundingClientRect().top;
      setShown(firstTop < window.innerHeight * 0.85);

      // Active stop = last section whose top has crossed the viewport middle
      let idx = -1;
      els.forEach((el, i) => {
        if (el && el.getBoundingClientRect().top <= mid) idx = i;
      });
      setActive(idx);

      // Continuous fill between first and last stop
      const lastTop = last.getBoundingClientRect().top;
      const span = Math.max(1, lastTop - firstTop);
      const progress = Math.min(1, Math.max(0, (mid - firstTop) / span));
      if (fillRef.current) fillRef.current.style.transform = `scaleY(${progress})`;
    };

    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(update);
    };
    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
      if (raf) cancelAnimationFrame(raf);
    };
  }, []);

  const go = (id: string) => {
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    document.getElementById(id)?.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
  };

  return (
    <nav className={`jaago-trail${shown ? ' is-shown' : ''}`} aria-label="Page sections">
      <div className="jaago-trail__rail">
        <span className="jaago-trail__track" aria-hidden="true">
          <span ref={fillRef} className="jaago-trail__fill" />
        </span>
        {STOPS.map((s, i) => {
          const state = i < active ? 'passed' : i === active ? 'current' : 'ahead';
          const isReward = i === STOPS.length - 1;
          return (
            <button
              key={s.id}
              type="button"
              className={`jaago-trail__stop is-${state}${isReward ? ' is-reward' : ''}`}
              onClick={() => go(s.id)}
              aria-current={state === 'current' ? 'step' : undefined}
              aria-label={s.label}
            >
              <span className="jaago-trail__dot" aria-hidden="true">
                {isReward ? s.emoji : ''}
              </span>
              <span className="jaago-trail__label">
                <span aria-hidden="true">{s.emoji}</span> {s.label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
