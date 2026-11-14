// Based on the AI Toolkit by NinA AI Agency, https://www.nina-ai.nl/en/toolkit/carousels/draaiwiel
// Ported to TypeScript + plain CSS (no Tailwind) for SOA JAAGO; rows and preview are supplied by the caller.
import { useEffect, useId, useRef, useState, useSyncExternalStore } from 'react';
import type { KeyboardEvent, PointerEvent, ReactNode } from 'react';
import './PickerDrum.css';

export interface DrumItem {
  key: string;
  title: string;
  sub: string;
  /** small 40 px thumbnail for the row */
  thumb: ReactNode;
}

const DEG = 20; // angle between rows
const RADIUS = 130; // drum radius (px)
const ROW = 44; // row height (px)
const PX_ROW = (RADIUS * DEG * Math.PI) / 180; // drag distance for one row (≈45 px)
const WHEEL_PX = 70; // wheel distance for one row
const SPRING = 0.014; // how fast the drum snaps onto a row

type Mode = 'rest' | 'drag' | 'free' | 'spring';
type State = { p: number; v: number; target: number; mode: Mode; active: number };

const RM = '(prefers-reduced-motion: reduce)';
const subRM = (cb: () => void) => {
  const mq = window.matchMedia(RM);
  mq.addEventListener('change', cb);
  return () => mq.removeEventListener('change', cb);
};
const getRM = () => window.matchMedia(RM).matches;

const drumTransform = (p: number) => `translateZ(${-RADIUS}px) rotateX(${p * DEG}deg)`;
function rowLook(a: number): { visibility: 'hidden' | 'visible'; opacity: number } {
  const gone = Math.abs(a) > 90;
  return { visibility: gone ? 'hidden' : 'visible', opacity: gone ? 0 : 1 - (Math.abs(a) / 90) * 0.8 };
}

/**
 * Picker drum (like a phone time picker) with a large preview of the chosen row.
 * Drag vertically or use the mouse wheel; release keeps turning with inertia and snaps onto a row.
 */
export default function PickerDrum({
  items,
  start = 0,
  label = 'Choose an item',
  onChange,
  renderPreview,
}: {
  items: DrumItem[];
  start?: number;
  label?: string;
  onChange?: (i: number) => void;
  renderPreview: (i: number) => ReactNode;
}) {
  const N = items.length;
  const MAX = N - 1;
  const clamp = (p: number) => Math.min(MAX, Math.max(0, p));
  const reduce = useSyncExternalStore(subRM, getRM, () => false);
  const baseId = useId();
  const [active, setActive] = useState(start);
  const list = useRef<HTMLDivElement>(null);
  const drum = useRef<HTMLDivElement>(null);
  const rows = useRef<(HTMLDivElement | null)[]>([]);
  const st = useRef<State>({ p: start, v: 0, target: start, mode: 'rest', active: start });
  const drag = useRef({ y: 0, p: 0, t: 0, moved: false, stopped: false, id: -1 });
  const wake = useRef(() => {});
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;

  const aim = (s: State, target: number) => {
    if (reduce) {
      s.p = target;
      s.target = target;
      s.v = 0;
      s.mode = 'rest';
    } else {
      s.target = target;
      s.mode = 'spring';
    }
  };

  useEffect(() => {
    const s = st.current;
    const el = list.current;
    let raf = 0;
    let prev = 0;
    let wheelTimer: ReturnType<typeof setTimeout> | undefined;

    const paint = () => {
      if (drum.current) drum.current.style.transform = drumTransform(s.p);
      for (let i = 0; i < N; i++) {
        const r = rows.current[i];
        if (!r) continue;
        const l = rowLook((i - s.p) * DEG);
        r.style.visibility = l.visibility;
        r.style.opacity = String(l.opacity);
      }
    };

    const tick = (now: number) => {
      raf = 0;
      let dt = Math.min(48, Math.max(0, now - prev));
      prev = now;
      while (dt > 0) {
        const h = Math.min(8, dt);
        dt -= h;
        if (s.mode === 'free') {
          s.p += s.v * h;
          s.v *= Math.exp(-h / 325);
          if (s.p < 0 || s.p > MAX) {
            s.mode = 'spring';
            s.target = clamp(Math.round(s.p));
          } else if (Math.abs(s.v) < 0.003) {
            s.mode = 'spring';
            s.target = clamp(Math.round(s.p + s.v * 325));
          }
        } else if (s.mode === 'spring') {
          const x = s.p - s.target;
          s.v += (-SPRING * SPRING * x - 2 * SPRING * s.v) * h;
          s.p += s.v * h;
          if (Math.abs(s.p - s.target) < 0.001 && Math.abs(s.v) < 0.0001) {
            s.p = s.target;
            s.v = 0;
            s.mode = 'rest';
          }
        }
      }
      paint();
      const a = clamp(Math.round(s.mode === 'spring' ? s.target : s.p));
      if (a !== s.active) {
        s.active = a;
        setActive(a);
        onChangeRef.current?.(a);
      }
      if (s.mode === 'free' || s.mode === 'spring') raf = requestAnimationFrame(tick);
    };

    const wakeUp = () => {
      if (raf) return;
      prev = performance.now();
      raf = requestAnimationFrame(tick);
    };
    wake.current = wakeUp;
    paint();

    const onWheel = (e: WheelEvent) => {
      if (s.mode === 'drag' || Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return;
      const d = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 320 : 1);
      const base = s.mode === 'spring' ? s.target : s.p;
      if ((d < 0 && base <= 0) || (d > 0 && base >= MAX)) return; // let the page scroll at the ends
      e.preventDefault();
      aim(s, clamp(base + d / WHEEL_PX));
      clearTimeout(wheelTimer);
      wheelTimer = setTimeout(() => {
        if (s.mode === 'drag') return;
        aim(s, clamp(Math.round(s.mode === 'spring' ? s.target : s.p)));
        wakeUp();
      }, 140);
      wakeUp();
    };
    el?.addEventListener('wheel', onWheel, { passive: false });
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(wheelTimer);
      el?.removeEventListener('wheel', onWheel);
      wake.current = () => {};
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reduce, N]);

  const pick = (i: number) => {
    aim(st.current, clamp(i));
    wake.current();
  };

  const down = (e: PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const s = st.current;
    const stopped = s.mode === 'free' || s.mode === 'spring';
    if (stopped) {
      s.mode = 'drag';
      s.v = 0;
    }
    drag.current = { y: e.clientY, p: s.p, t: performance.now(), moved: false, stopped, id: e.pointerId };
  };
  const move = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (d.id !== e.pointerId) return;
    const dy = e.clientY - d.y;
    if (!d.moved) {
      if (Math.abs(dy) < 6) return;
      d.moved = true;
      e.currentTarget.setPointerCapture(e.pointerId);
    }
    const s = st.current;
    s.mode = 'drag';
    let p = d.p - dy / PX_ROW;
    if (p < 0) p = p / 3;
    if (p > MAX) p = MAX + (p - MAX) / 3;
    const now = performance.now();
    const dt = now - d.t;
    if (dt > 0) s.v = 0.7 * ((p - s.p) / dt) + 0.3 * s.v;
    d.t = now;
    s.p = p;
    wake.current();
  };
  const up = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (d.id !== e.pointerId) return;
    d.id = -1;
    if (!d.moved && !d.stopped) return;
    const s = st.current;
    if (performance.now() - d.t > 80) s.v = 0;
    if (d.moved && !reduce && s.p > 0 && s.p < MAX && Math.abs(s.v) > 0.002) {
      s.v = Math.max(-0.03, Math.min(0.03, s.v));
      s.mode = 'free';
    } else aim(s, clamp(Math.round(s.p)));
    wake.current();
  };
  const key = (e: KeyboardEvent<HTMLDivElement>) => {
    const s = st.current;
    const base = Math.round(s.mode === 'spring' ? s.target : s.p);
    const to: Record<string, number | undefined> = { ArrowUp: base - 1, ArrowDown: base + 1, Home: 0, End: MAX };
    if (to[e.key] === undefined) return;
    e.preventDefault();
    pick(to[e.key]!);
  };

  return (
    <div className="pd" role="region" aria-roledescription="carousel" aria-label={label}>
      <div
        ref={list}
        className="pd-drum"
        role="listbox"
        tabIndex={0}
        aria-label={label}
        aria-activedescendant={`${baseId}-${active}`}
        onKeyDown={key}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
        onPointerLeave={(e) => {
          if (!drag.current.moved) up(e);
        }}
      >
        <div className="pd-view">
          <div className="pd-window" aria-hidden="true" style={{ height: ROW + 4 }} />
          <div ref={drum} className="pd-cyl" style={{ transform: drumTransform(start) }}>
            {items.map((it, i) => {
              const l = rowLook((i - start) * DEG);
              return (
                <div
                  key={it.key}
                  ref={(el) => {
                    rows.current[i] = el;
                  }}
                  id={`${baseId}-${i}`}
                  role="option"
                  aria-selected={i === active}
                  className={`pd-row${i === active ? ' is-on' : ''}`}
                  onClick={() => !drag.current.moved && pick(i)}
                  style={{ height: ROW, top: -ROW / 2, transform: `rotateX(${-i * DEG}deg) translateZ(${RADIUS}px)`, visibility: l.visibility, opacity: l.opacity }}
                >
                  <span className="pd-thumb">{it.thumb}</span>
                  <span className="pd-text">
                    <strong>{it.title}</strong>
                    <small>{it.sub}</small>
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </div>
      <div className="pd-preview" aria-live="polite">
        {items.map((it, i) => (
          <div key={it.key} className={`pd-preview__slide${i === active ? ' is-on' : ''}`} aria-hidden={i !== active}>
            {renderPreview(i)}
          </div>
        ))}
      </div>
    </div>
  );
}
