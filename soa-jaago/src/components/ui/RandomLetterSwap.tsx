import { useCallback, useRef } from 'react';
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
  const letters = [...label];

  // a fresh random order every time the pointer arrives
  const shuffle = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    const spans = el.querySelectorAll<HTMLElement>('.rls-l');
    const order = [...spans.keys()].sort(() => Math.random() - 0.5);
    order.forEach((idx, k) => spans[idx].style.setProperty('--d', `${(k * staggerDuration).toFixed(3)}s`));
  }, [staggerDuration]);

  return (
    <span ref={ref} className={`rls ${className}`.trim()} style={{ ['--dur' as string]: `${duration}s` }} onPointerEnter={shuffle} onFocus={shuffle}>
      <span className="rls-sr">{label}</span>
      {letters.map((ch, i) => (
        <span key={i} className="rls-l" aria-hidden="true">
          <span className="rls-a">{ch === ' ' ? ' ' : ch}</span>
          <span className="rls-b">{ch === ' ' ? ' ' : ch}</span>
        </span>
      ))}
    </span>
  );
}
