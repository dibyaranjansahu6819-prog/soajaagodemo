// Based on the AI Toolkit by NinA AI Agency, https://www.nina-ai.nl/en/toolkit/cinematic/ogen-knop
// Ported to TypeScript + plain CSS (no Tailwind) for SOA JAAGO.
import { useEffect, useRef, useSyncExternalStore } from 'react';
import type { ReactNode } from 'react';
import './EyesButton.css';

const RM = '(prefers-reduced-motion: reduce)';
const subRM = (cb: () => void) => {
  const mq = window.matchMedia(RM);
  mq.addEventListener('change', cb);
  return () => mq.removeEventListener('change', cb);
};
const getRM = () => window.matchMedia(RM).matches;

const RANGE = 240; // px around the button in which the eyes grow
const MAX_SCALE = 1.25;
const PUPIL_OUT = 6.5; // max pupil offset from the eye centre (px)
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

/**
 * Pill button with two eyes that follow the cursor across the page. Come close and they
 * open wide; press and they squeeze shut (^ ^). Now and then they blink on their own.
 */
export default function EyesButton({ children, onClick, disabled = false }: { children: ReactNode; onClick?: () => void; disabled?: boolean }) {
  const reduce = useSyncExternalStore(subRM, getRM, () => false);
  const holder = useRef<HTMLSpanElement>(null);
  const btn = useRef<HTMLButtonElement>(null);
  const eyes = useRef<(HTMLSpanElement | null)[]>([]);
  const whites = useRef<(HTMLSpanElement | null)[]>([]);
  const pupils = useRef<(HTMLSpanElement | null)[]>([]);
  const shut = useRef<(SVGSVGElement | null)[]>([]);
  const pressed = useRef(false);

  useEffect(() => {
    const k = btn.current;
    const h = holder.current;
    if (!k || !h) return;
    const s = { x: 0, y: 0, mouse: false, seen: false, px: [0, 0], py: [0, 0], scale: 1, pupil: 1, rx: 0, ry: 0, lift: 0, closed: 0 };
    let raf = 0;
    let prev = performance.now();
    let visible = false;
    let nextBlink = prev + 1500 + Math.random() * 2500;
    let blinkStart = -1e9;
    if (reduce) h.style.transform = '';

    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      const dt = Math.min(64, Math.max(1, now - prev));
      prev = now;
      const ease = (b: number) => 1 - Math.pow(1 - b, dt / 16.67);
      const r = k.getBoundingClientRect();
      const mx = r.left + r.width / 2;
      const my = r.top + r.height / 2;
      const ox = Math.max(r.left - s.x, 0, s.x - r.right);
      const oy = Math.max(r.top - s.y, 0, s.y - r.bottom);
      const edge = Math.hypot(ox, oy);
      const near = s.seen ? Math.max(0, 1 - edge / RANGE) : 0;
      const hover = s.seen && s.mouse && edge === 0;

      if (now > nextBlink) {
        blinkStart = now;
        nextBlink = now + (Math.random() < 0.2 ? 280 : 2500 + Math.random() * 3500);
      }
      const bt = now - blinkStart;
      const blink = bt < 60 ? bt / 60 : bt < 100 ? 1 : bt < 180 ? 1 - (bt - 100) / 80 : 0;
      s.closed += ((pressed.current ? 1 : 0) - s.closed) * ease(0.45);
      s.scale += ((reduce ? 1 : 1 + (MAX_SCALE - 1) * near) - s.scale) * ease(0.15);
      s.pupil += ((reduce ? 1 : 1 + 0.3 * near) - s.pupil) * ease(0.15);

      for (let i = 0; i < 2; i++) {
        const eye = eyes.current[i];
        if (!eye) continue;
        const o = eye.getBoundingClientRect();
        const vx = s.seen ? s.x - (o.left + o.width / 2) : 0;
        const vy = s.seen ? s.y - (o.top + o.height / 2) - (hover ? 28 : 0) : 0;
        const ang = Math.atan2(vy, vx);
        const out = Math.min(PUPIL_OUT - (s.pupil - 1) * 4, Math.hypot(vx, vy) * 0.08);
        s.px[i] += (Math.cos(ang) * out - s.px[i]) * ease(0.22);
        s.py[i] += (Math.sin(ang) * out - s.py[i]) * ease(0.22);
        eye.style.transform = `scale(${s.scale.toFixed(3)})`;
        const p = pupils.current[i];
        if (p) p.style.transform = `translate(${s.px[i].toFixed(2)}px, ${s.py[i].toFixed(2)}px) scale(${s.pupil.toFixed(3)})`;
        const w = whites.current[i];
        if (w) w.style.transform = `scaleY(${Math.max(0, 1 - Math.max(blink * 0.92, s.closed * 1.05)).toFixed(3)})`;
        const arc = shut.current[i];
        if (arc) arc.style.opacity = s.closed.toFixed(3);
      }

      if (!reduce) {
        const rxT = hover ? 5 + clamp(-(s.y - my) / r.height, -1, 1) * 6 : 0;
        const ryT = hover ? clamp((s.x - mx) / (r.width / 2), -1, 1) * 8 : clamp((s.x - mx) / 400, -1, 1) * 5 * near;
        s.rx += (rxT - s.rx) * ease(0.12);
        s.ry += (ryT - s.ry) * ease(0.12);
        s.lift += ((hover ? -2 : 0) - s.lift) * ease(0.15);
        h.style.transform = `perspective(600px) translateY(${s.lift.toFixed(2)}px) rotateX(${s.rx.toFixed(2)}deg) rotateY(${s.ry.toFixed(2)}deg)`;
      }
    };

    const start = () => {
      if (raf || !visible || document.hidden) return;
      prev = performance.now();
      raf = requestAnimationFrame(tick);
    };
    const stop = () => {
      cancelAnimationFrame(raf);
      raf = 0;
    };
    const vis = () => (document.hidden ? stop() : start());
    const io = new IntersectionObserver((e) => {
      visible = e[0]?.isIntersecting ?? false;
      if (visible) start();
      else stop();
    });
    io.observe(k);
    document.addEventListener('visibilitychange', vis);
    const point = (e: PointerEvent) => {
      s.x = e.clientX;
      s.y = e.clientY;
      s.mouse = e.pointerType === 'mouse';
      s.seen = true;
    };
    window.addEventListener('pointermove', point, { passive: true });
    window.addEventListener('pointerdown', point, { passive: true });
    return () => {
      stop();
      io.disconnect();
      document.removeEventListener('visibilitychange', vis);
      window.removeEventListener('pointermove', point);
      window.removeEventListener('pointerdown', point);
    };
  }, [reduce]);

  const press = (on: boolean) => {
    pressed.current = on;
    if (btn.current) btn.current.dataset.pressed = on ? 'yes' : 'no';
  };

  return (
    <span ref={holder} className="eb-holder">
      <button
        ref={btn}
        type="button"
        className="eb"
        disabled={disabled}
        onClick={onClick}
        onPointerDown={() => press(true)}
        onPointerUp={() => press(false)}
        onPointerLeave={() => press(false)}
        onPointerCancel={() => press(false)}
        onKeyDown={(e) => {
          if (e.key === ' ' || e.key === 'Enter') press(true);
        }}
        onKeyUp={() => press(false)}
        onBlur={() => press(false)}
      >
        <span aria-hidden="true" className="eb-eyes">
          {[0, 1].map((i) => (
            <span
              key={i}
              ref={(el) => {
                eyes.current[i] = el;
              }}
              className="eb-eye"
            >
              <span
                ref={(el) => {
                  whites.current[i] = el;
                }}
                className="eb-white"
              >
                <span
                  ref={(el) => {
                    pupils.current[i] = el;
                  }}
                  className="eb-pupil"
                >
                  <i />
                </span>
              </span>
              <svg
                ref={(el) => {
                  shut.current[i] = el;
                }}
                viewBox="0 0 24 24"
                className="eb-shut"
              >
                <path d="M6 15.5 12 9.5l6 6" fill="none" stroke="white" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </span>
          ))}
        </span>
        <span>{children}</span>
        <svg aria-hidden="true" viewBox="0 0 16 16" className="eb-arrow">
          <path d="M3 8h9.5M8.5 4 12.5 8l-4 4" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </button>
    </span>
  );
}
