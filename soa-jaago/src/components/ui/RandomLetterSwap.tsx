import { useCallback, useEffect, useRef } from 'react';
import './RandomLetterSwap.css';

/**
 * Random letter swap — on hover every letter slides up and a copy slides in from below, in a
 * random order with a short stagger and a springy ease. Plain React + CSS (no animation library).
 */
export default function RandomLetterSwap({
  label,
  staggerDuration = 0.025,
  duration = 0.6,
  className = '',
}: {
  label: string;
  /** seconds between letters */
  staggerDuration?: number;
  /** seconds for each letter */
  duration?: number;
  className?: string;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  const timer = useRef(0);
  const letters = [...label];
  useEffect(() => () => window.clearTimeout(timer.current), []);

  // a fresh random order every time the pointer arrives
  const shuffle = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    const spans = el.querySelectorAll<HTMLElement>('.rls-l');
    const order = [...spans.keys()].sort(() => Math.random() - 0.5);
    order.forEach((idx, k) => spans[idx].style.setProperty('--d', `${(k * staggerDuration).toFixed(3)}s`));
  }, [staggerDuration]);

  // a click or tap plays the swap once (touch screens have no hover)
  const play = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    shuffle();
    el.classList.remove('is-play');
    void el.offsetWidth;
    el.classList.add('is-play');
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => el.classList.remove('is-play'), (duration + staggerDuration * letters.length) * 1000 + 150);
  }, [shuffle, duration, staggerDuration, letters.length]);

  return (
    <span ref={ref} className={`rls ${className}`.trim()} style={{ ['--dur' as string]: `${duration}s` }} onPointerEnter={shuffle} onFocus={shuffle} onPointerDown={play}>
      <span className="rls-sr">{label}</span>
      {letters.map((ch, i) => (
        <span key={i} className="rls-l" aria-hidden="true">
          <span className="rls-a">{ch === ' ' ? '\u00A0' : ch}</span>
          <span className="rls-b">{ch === ' ' ? '\u00A0' : ch}</span>
        </span>
      ))}
    </span>
  );
}
