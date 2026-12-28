'use client';
// Snapping charts: bars and meters grow quickly when they first come into view and settle with a tiny overshoot
// (ease-out-back, 0.6 s, 50 ms between bars), and their numbers count up in step. One shared IntersectionObserver
// and one MutationObserver serve the whole site; the motion itself is CSS (src/styles/snap.css), so the main thread
// only flips a class. Every chart is fully drawn within ~1 s of appearing.
import { useEffect, useRef, useState } from 'react';
import { SNAP_MS, easeOutBack } from './snapCore';

/**
 * A number that counts up with its bar: 0 → value over 0.6 s on the same ease-out-back curve, starting when it
 * scrolls into view (`delayMs` lines it up with a staggered bar). Later value changes ease from the current number.
 */
export function SnapNumber({ value, delayMs = 0, format }: { value: number; delayMs?: number; format?: (n: number) => string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [shown, setShown] = useState<number>(0);
  const started = useRef(false);
  const current = useRef(shown);

  useEffect(() => {
    let raf = 0;
    let timer = 0;
    const run = (from: number, wait: number) => {
      timer = window.setTimeout(() => {
        const t0 = performance.now();
        const step = (now: number) => {
          const p = Math.min(1, (now - t0) / SNAP_MS);
          const v = Math.round(from + (value - from) * easeOutBack(p));
          current.current = v;
          setShown(v);
          if (p < 1) raf = requestAnimationFrame(step);
        };
        raf = requestAnimationFrame(step);
      }, wait);
    };
    if (started.current) {
      run(current.current, 0);
    } else {
      const el = ref.current;
      if (!el) return;
      const io = new IntersectionObserver(
        ([e]) => {
          if (!e?.isIntersecting) return;
          io.disconnect();
          started.current = true;
          run(0, delayMs);
        },
        { threshold: 0.25 },
      );
      io.observe(el);
      return () => {
        io.disconnect();
        window.clearTimeout(timer);
        cancelAnimationFrame(raf);
      };
    }
    return () => {
      window.clearTimeout(timer);
      cancelAnimationFrame(raf);
    };
  }, [value, delayMs]);

  return (
    <span ref={ref} className="snap-num">
      {format ? format(Math.max(0, shown)) : Math.max(0, shown).toLocaleString('en-IN')}
    </span>
  );
}
