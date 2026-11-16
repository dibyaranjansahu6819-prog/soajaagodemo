import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import './SpotlightStage.css';

/**
 * Full-screen "cursor spotlight" stage (inspired by 21st.dev's cursor-spotlight scene, rebuilt
 * natively — no Remotion / zod): a torch sweeps a dark page from the bottom-right to the centre,
 * the light then opens up, and afterwards a soft torch follows the pointer.
 * Esc or ✕ closes it. With reduced motion the intro is shorter.
 */
const SWEEP_MS = 1700;
const OPEN_MS = 900;

const easeInOut = (t: number) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
const easeOut = (t: number) => 1 - Math.pow(1 - t, 3);

export default function SpotlightStage({
  onClose,
  tint = '#a78bfa',
  label,
  children,
}: {
  onClose: () => void;
  tint?: string;
  label: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [phase, setPhase] = useState<'sweep' | 'open' | 'live'>('sweep');

  // torch intro: sweep → open → live
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const w = window.innerWidth;
    const h = window.innerHeight;
    const set = (x: number, y: number, r: number) => {
      el.style.setProperty('--x', `${x}px`);
      el.style.setProperty('--y', `${y}px`);
      el.style.setProperty('--r', `${r}px`);
    };
    // The torch intro is the point of this element, so it also plays with reduced motion —
    // just shorter and calmer (same product decision as the Our Story reveals).
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const SWEEP = calm ? 1100 : SWEEP_MS;
    const OPEN = calm ? 600 : OPEN_MS;
    const torch = Math.max(120, Math.min(w, h) * 0.17);
    const far = Math.hypot(w, h);
    // quadratic path: bottom-right → sweeps left → settles on the centre
    const P = [
      [w * 0.9, h * 0.92],
      [w * 0.08, h * 0.62],
      [w * 0.5, h * 0.44],
    ];
    let raf = 0;
    const t0 = performance.now();
    const tick = (now: number) => {
      const t = now - t0;
      if (t < SWEEP) {
        const k = easeInOut(t / SWEEP);
        const a = (1 - k) * (1 - k);
        const b = 2 * (1 - k) * k;
        const c = k * k;
        set(a * P[0][0] + b * P[1][0] + c * P[2][0], a * P[0][1] + b * P[1][1] + c * P[2][1], torch);
      } else if (t < SWEEP + OPEN) {
        setPhase((p) => (p === 'sweep' ? 'open' : p));
        const k = easeOut((t - SWEEP) / OPEN);
        set(P[2][0], P[2][1], torch + (far - torch) * k);
      } else {
        set(P[2][0], P[2][1], far);
        setPhase('live');
        window.clearTimeout(fallback);
        return;
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    // safety net: if animation frames are paused (background tab), still open the light
    const fallback = window.setTimeout(() => {
      cancelAnimationFrame(raf);
      set(P[2][0], P[2][1], far);
      setPhase('live');
    }, SWEEP + OPEN + 400);
    return () => {
      cancelAnimationFrame(raf);
      window.clearTimeout(fallback);
    };
  }, []);

  // pointer torch once the light is open; Esc closes; page behind doesn't scroll
  useEffect(() => {
    const el = ref.current;
    const onMove = (e: PointerEvent) => {
      if (!el || el.dataset.phase !== 'live') return;
      el.style.setProperty('--x', `${e.clientX}px`);
      el.style.setProperty('--y', `${e.clientY}px`);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('keydown', onKey);
    };
  }, [onClose]);

  return createPortal(
    <div ref={ref} className="ss" data-phase={phase} style={{ ['--tint' as string]: tint }} role="dialog" aria-modal="true" aria-label={label}>
      <div className="ss-bg" aria-hidden="true" />
      <div className="ss-glow" aria-hidden="true" />
      <div className="ss-content">{children}</div>
      <div className="ss-dark" aria-hidden="true" />
      <span className="ss-cursor" aria-hidden="true" />
      <button type="button" className="ss-close" onClick={onClose} aria-label="Close">
        <X size={18} /> <span>Esc</span>
      </button>
    </div>,
    document.body
  );
}
