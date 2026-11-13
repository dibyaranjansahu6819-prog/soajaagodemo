import { useEffect, useRef, useState } from 'react';
import { ChartColumn, MapPin, MessageCircle, Handshake, Trophy, Images, Gift } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import './ScrollTrail.css';

/**
 * JAAGO Trail — right-edge journey rail (desktop ≥1100px).
 *  • gradient fill with a glowing "comet" head that rides the scroll position
 *  • live % readout above the rail
 *  • each stop bursts a ripple the moment you pass it
 *  • the current stop briefly "peeks" its label, then tucks it away
 *  • magnetic hover: hovered stop grows, its neighbours lean in
 *  • final stop = 🎁 +10 reward; reaching it fires a confetti burst once
 */
interface Stop {
  id: string;
  label: string;
  icon: LucideIcon;
}

const STOPS: Stop[] = [
  { id: 'live-impact', label: 'Our impact', icon: ChartColumn },
  { id: 'impact-map', label: 'Where change happens', icon: MapPin },
  { id: 'community', label: 'Trending ideas', icon: MessageCircle },
  { id: 'missions', label: 'Join a mission', icon: Handshake },
  { id: 'hall-of-fame', label: 'Legends', icon: Trophy },
  { id: 'gallery', label: 'Gallery', icon: Images },
  { id: 'pledge-donate', label: 'Claim +10 JAAGO Score', icon: Gift },
];

const CONFETTI = Array.from({ length: 14 }, (_, i) => i);

export default function ScrollTrail() {
  const [active, setActive] = useState(-1);
  const [shown, setShown] = useState(false);
  const [peek, setPeek] = useState(-1);
  const [celebrate, setCelebrate] = useState(false);
  const fillRef = useRef<HTMLSpanElement>(null);
  const headRef = useRef<HTMLSpanElement>(null);
  const pctRef = useRef<HTMLSpanElement>(null);
  const celebrated = useRef(false);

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

      let idx = -1;
      els.forEach((el, i) => {
        if (el && el.getBoundingClientRect().top <= mid) idx = i;
      });
      setActive(idx);

      const lastTop = last.getBoundingClientRect().top;
      const span = Math.max(1, lastTop - firstTop);
      const progress = Math.min(1, Math.max(0, (mid - firstTop) / span));
      if (fillRef.current) fillRef.current.style.transform = `scaleY(${progress})`;
      if (headRef.current) {
        headRef.current.style.top = `${progress * 100}%`;
        headRef.current.style.opacity = progress > 0.005 && progress < 0.995 ? '1' : '0';
      }
      if (pctRef.current) pctRef.current.textContent = `${Math.round(progress * 100)}%`;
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

  // Peek the label of the stop you just arrived at
  useEffect(() => {
    if (active < 0) return;
    setPeek(active);
    const t = setTimeout(() => setPeek(-1), 1800);
    return () => clearTimeout(t);
  }, [active]);

  // One-time celebration when the reward stop is reached
  useEffect(() => {
    if (active === STOPS.length - 1 && !celebrated.current) {
      celebrated.current = true;
      setCelebrate(true);
      const t = setTimeout(() => setCelebrate(false), 1600);
      return () => clearTimeout(t);
    }
  }, [active]);

  const go = (id: string) => {
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    document.getElementById(id)?.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
  };

  return (
    <nav className={`jaago-trail${shown ? ' is-shown' : ''}`} aria-label="Page sections">
      <span className="jaago-trail__pct" ref={pctRef} aria-hidden="true">
        0%
      </span>
      <div className="jaago-trail__rail">
        <span className="jaago-trail__track" aria-hidden="true">
          <span ref={fillRef} className="jaago-trail__fill" />
        </span>
        <span ref={headRef} className="jaago-trail__head" aria-hidden="true" />

        {STOPS.map((s, i) => {
          const state = i < active ? 'passed' : i === active ? 'current' : 'ahead';
          const isReward = i === STOPS.length - 1;
          const Icon = s.icon;
          return (
            <button
              key={s.id}
              type="button"
              className={`jaago-trail__stop is-${state}${isReward ? ' is-reward' : ''}${peek === i ? ' is-peek' : ''}`}
              onClick={() => go(s.id)}
              aria-current={state === 'current' ? 'step' : undefined}
              aria-label={s.label}
            >
              <span className="jaago-trail__dot" aria-hidden="true">
                {(isReward || state === 'current') && <Icon size={isReward ? 13 : 9} strokeWidth={2.6} />}
                {state !== 'ahead' && <span className="jaago-trail__ripple" />}
              </span>
              <span className="jaago-trail__label">
                <Icon size={13} strokeWidth={2.4} aria-hidden="true" />
                {s.label}
                <em>{String(i + 1).padStart(2, '0')}</em>
              </span>
              {isReward && celebrate && (
                <span className="jaago-trail__confetti" aria-hidden="true">
                  {CONFETTI.map((c) => (
                    <i key={c} style={{ '--i': c } as React.CSSProperties} />
                  ))}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </nav>
  );
}
