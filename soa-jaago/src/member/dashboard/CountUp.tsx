import { useEffect, useRef, useState } from 'react';
import { SNAP_MS, easeOutBack } from '../../lib/snapCore';

const reduced = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

/** A number that counts up from 0 the first time it scrolls into view. */
export default function CountUp({ value, ms = SNAP_MS }: { value: number; ms?: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [shown, setShown] = useState(reduced() ? value : 0);
  const started = useRef(false);

  useEffect(() => {
    if (reduced()) {
      setShown(value);
      return;
    }
    const el = ref.current;
    if (!el) return;
    let raf = 0;
    const run = (from: number) => {
      const t0 = performance.now();
      const step = (now: number) => {
        const p = Math.min(1, (now - t0) / ms);
        const e = easeOutBack(p); // same snap curve as the meters (src/lib/snap.tsx)
        setShown(Math.max(0, Math.round(from + (value - from) * e)));
        if (p < 1) raf = requestAnimationFrame(step);
      };
      raf = requestAnimationFrame(step);
    };
    if (started.current) {
      run(shown);
      return () => cancelAnimationFrame(raf);
    }
    const io = new IntersectionObserver(
      ([e]) => {
        if (!e.isIntersecting) return;
        io.disconnect();
        started.current = true;
        run(0);
      },
      { threshold: 0.4 }
    );
    io.observe(el);
    return () => {
      io.disconnect();
      cancelAnimationFrame(raf);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, ms]);

  return (
    <span ref={ref} className="fx-count">
      {shown.toLocaleString()}
    </span>
  );
}

