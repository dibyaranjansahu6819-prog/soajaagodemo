import { useEffect, useMemo, useRef, useState } from 'react';
import { PILLARS, PILLAR_SHORT } from '../memberImpact';
import type { Pillar } from '../memberImpact';

const R = 128; // outer ring radius (viewBox is 0..400, centre 200,200)
const C = 200;
const RINGS = [0.25, 0.5, 0.75, 1];
const SCAN_MS = 1700;
const GROW_MS = 1150;

const angle = (i: number) => -Math.PI / 2 + (i * 2 * Math.PI) / PILLARS.length;
const pt = (i: number, r: number) => ({ x: C + Math.cos(angle(i)) * r, y: C + Math.sin(angle(i)) * r });
// gentle overshoot so the shape "settles" into place
const easeOutBack = (t: number) => 1 + 2.2 * Math.pow(t - 1, 3) + 1.2 * Math.pow(t - 1, 2);

/**
 * 8-pillar radar for the member's verified work.
 * Scrolling it into view runs a radar-scanner sweep, then the shape rises from the centre.
 */
export default function PillarRadar({ points }: { points: Record<Pillar, number> }) {
  const ref = useRef<HTMLDivElement>(null);
  const [phase, setPhase] = useState<'idle' | 'scan' | 'grow' | 'done'>('idle');
  const [k, setK] = useState(0); // 0 → 1 while the shape grows
  const [hover, setHover] = useState<number | null>(null);

  const max = Math.max(50, ...Object.values(points));
  const values = PILLARS.map((p) => points[p]);
  const norm = values.map((v) => (v / max) * 100);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(
      ([e]) => {
        if (!e.isIntersecting) return;
        io.disconnect();
        setPhase('scan');
      },
      { threshold: 0.45 }
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    if (phase === 'scan') {
      const t = window.setTimeout(() => setPhase('grow'), SCAN_MS);
      return () => window.clearTimeout(t);
    }
    if (phase === 'grow') {
      let raf = 0;
      const t0 = performance.now();
      const step = (now: number) => {
        const p = Math.min(1, (now - t0) / GROW_MS);
        setK(easeOutBack(p));
        if (p < 1) raf = requestAnimationFrame(step);
        else setPhase('done');
      };
      raf = requestAnimationFrame(step);
      return () => cancelAnimationFrame(raf);
    }
  }, [phase]);

  const shape = useMemo(
    () => norm.map((v, i) => pt(i, Math.max(4, (v / 100) * R) * k)),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [k, norm.join(',')]
  );
  const poly = shape.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');

  const ranked = PILLARS.map((p, i) => ({ p, v: values[i], i })).sort((a, b) => b.v - a.v);
  const strongest = ranked[0];
  const next = [...ranked].reverse().find((r) => r.v === 0) ?? ranked[ranked.length - 1];
  const shown = phase === 'grow' || phase === 'done';

  return (
    <div className={`pr is-${phase}`} ref={ref}>
      <div className="pr-chart">
        <svg viewBox="0 0 400 400" role="img" aria-label={`Contribution across JAAGO's eight pillars. Strongest: ${strongest.p}.`}>
          <defs>
            {/* cyan → royal blue */}
            <linearGradient id="pr-fill" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#22d3ee" stopOpacity="0.55" />
              <stop offset="55%" stopColor="#38bdf8" stopOpacity="0.38" />
              <stop offset="100%" stopColor="#2563eb" stopOpacity="0.45" />
            </linearGradient>
            <linearGradient id="pr-stroke" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#06b6d4" />
              <stop offset="100%" stopColor="#1d4ed8" />
            </linearGradient>
            <radialGradient id="pr-halo" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="#22d3ee" stopOpacity="0.22" />
              <stop offset="60%" stopColor="#38bdf8" stopOpacity="0.08" />
              <stop offset="100%" stopColor="#38bdf8" stopOpacity="0" />
            </radialGradient>
            <linearGradient id="pr-beam" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#22d3ee" stopOpacity="0" />
              <stop offset="100%" stopColor="#22d3ee" stopOpacity="0.55" />
            </linearGradient>
            <filter id="pr-glow" x="-30%" y="-30%" width="160%" height="160%">
              <feGaussianBlur in="SourceAlpha" stdDeviation="7" result="b" />
              <feFlood floodColor="#22d3ee" floodOpacity="0.55" />
              <feComposite in2="b" operator="in" result="g" />
              <feMerge>
                <feMergeNode in="g" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>

          {/* soft cyan halo + alternating bands */}
          <circle cx={C} cy={C} r={R + 24} fill="url(#pr-halo)" />
          {[...RINGS].reverse().map((f, k) => (
            <polygon key={`band-${f}`} className={`pr-band${k % 2 ? ' is-alt' : ''}`} points={PILLARS.map((_, i) => pt(i, R * f)).map((p) => `${p.x},${p.y}`).join(' ')} />
          ))}
          {/* grid */}
          {RINGS.map((f) => (
            <polygon key={f} className="pr-ring" points={PILLARS.map((_, i) => pt(i, R * f)).map((p) => `${p.x},${p.y}`).join(' ')} />
          ))}
          {PILLARS.map((_, i) => {
            const e = pt(i, R);
            return <line key={i} className="pr-axis" x1={C} y1={C} x2={e.x} y2={e.y} />;
          })}

          {/* scanner: rotating beam + pings while scanning */}
          <g className="pr-sweep" aria-hidden="true">
            <circle cx={C} cy={C} r={R + 6} fill="transparent" />
            <path d={`M${C},${C} L${C + R + 6},${C} A${R + 6},${R + 6} 0 0,0 ${C + Math.cos(-0.9) * (R + 6)},${C + Math.sin(-0.9) * (R + 6)} Z`} fill="url(#pr-beam)" />
            <line x1={C} y1={C} x2={C + R + 6} y2={C} className="pr-sweep__edge" />
          </g>
          <circle className="pr-ping" cx={C} cy={C} r={R} aria-hidden="true" />
          <circle className="pr-ping is-2" cx={C} cy={C} r={R} aria-hidden="true" />

          {/* the member's shape */}
          {shown && (
            <>
              <polygon className="pr-shape" points={poly} fill="url(#pr-fill)" stroke="url(#pr-stroke)" filter="url(#pr-glow)" />
              {shape.map((p, i) => (
                <circle
                  key={PILLARS[i]}
                  className={`pr-dot${hover === i ? ' is-hover' : ''}`}
                  cx={p.x}
                  cy={p.y}
                  r={hover === i ? 6.5 : 4.5}
                  onPointerEnter={() => setHover(i)}
                  onPointerLeave={() => setHover(null)}
                />
              ))}
            </>
          )}
          <circle className="pr-core" cx={C} cy={C} r={3.5} />

          {/* labels */}
          {PILLARS.map((p, i) => {
            const l = pt(i, R + 30);
            const anchor = Math.abs(l.x - C) < 8 ? 'middle' : l.x > C ? 'start' : 'end';
            return (
              <text
                key={p}
                className={`pr-label${hover === i ? ' is-hover' : ''}`}
                x={l.x}
                y={l.y + 4}
                textAnchor={anchor}
                onPointerEnter={() => setHover(i)}
                onPointerLeave={() => setHover(null)}
              >
                {PILLAR_SHORT[p]}
              </text>
            );
          })}
        </svg>
        <p className="pr-status" aria-live="polite">
          {phase === 'scan' || phase === 'idle' ? (
            <>
              <i /> Scanning your verified work…
            </>
          ) : hover !== null ? (
            <>
              <b>{PILLARS[hover]}</b> · {values[hover]} pts
            </>
          ) : (
            'Hover a point to see the pillar'
          )}
        </p>
      </div>

      <div className="pr-side">
        <ul className="pr-list">
          {ranked.map(({ p, v, i }) => (
            <li key={p} className={hover === i ? 'is-hover' : ''} onPointerEnter={() => setHover(i)} onPointerLeave={() => setHover(null)}>
              <span>{p}</span>
              <b>{v}</b>
              <i>
                <em style={{ width: shown ? `${Math.max(v ? 4 : 0, (v / max) * 100)}%` : '0%' }} />
              </i>
            </li>
          ))}
        </ul>
        <div className="pr-tips">
          <p>
            <strong>Strongest:</strong> {strongest.p}
          </p>
          <p>
            <strong>Try next:</strong> {next.p} — balance across all eight pillars is the JAAGO way.
          </p>
        </div>
      </div>
    </div>
  );
}
