import { useEffect, useRef, useState } from 'react';

interface DecodeNumberProps {
  /** Final text, e.g. "1,250+". Only digits are scrambled; commas, "+" etc. stay put. */
  value: string;
  /** Scramble duration in ms (default 500). */
  duration?: number;
  /** Bump this number to replay the effect (e.g. on hover). */
  replayKey?: number;
  className?: string;
}

const DIGITS = '0123456789';

/**
 * DecodeNumber — "decrypts" a stat: digits flicker randomly, then lock in
 * left-to-right. Runs once when scrolled into view and again whenever
 * `replayKey` changes. (Runs even with prefers-reduced-motion: it is a 0.5s,
 * in-place text change with no movement.)
 */
export default function DecodeNumber({ value, duration = 500, replayKey = 0, className }: DecodeNumberProps) {
  const ref = useRef<HTMLSpanElement>(null);
  const [display, setDisplay] = useState(value);
  const [seen, setSeen] = useState(false);

  // Start when the number first enters the viewport
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setSeen(true);
          io.disconnect();
        }
      },
      { threshold: 0.4 }
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    if (!seen) return;
    const chars = value.split('');
    const digitIdx = chars.map((c, i) => (DIGITS.includes(c) ? i : -1)).filter((i) => i >= 0);
    const start = performance.now();
    let frame = 0;

    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      // Digits lock in from left to right as time progresses
      const locked = Math.floor(t * digitIdx.length);
      const next = chars.slice();
      digitIdx.forEach((pos, n) => {
        if (n >= locked) next[pos] = DIGITS[Math.floor(Math.random() * 10)];
      });
      setDisplay(t >= 1 ? value : next.join(''));
      if (t < 1) frame = requestAnimationFrame(tick);
    };

    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [seen, value, duration, replayKey]);

  return (
    <span ref={ref} className={className} aria-label={value} style={{ fontVariantNumeric: 'tabular-nums' }}>
      <span aria-hidden="true">{display}</span>
    </span>
  );
}
