import { useEffect, useMemo, useRef, useState } from 'react';
import { SnapNumber } from '../../lib/snap';
import './GrowthChart.css';

export interface GrowthPoint {
  month: string;
  totalMembers: number;
  activeVolunteers: number;
  missions: number;
}

const W = 760;
const H = 280;
const PAD = { l: 44, r: 16, t: 18, b: 34 };

/** Smooth path through points (Catmull-Rom → cubic Bézier). */
function smooth(pts: { x: number; y: number }[]) {
  if (!pts.length) return '';
  let d = `M${pts[0].x},${pts[0].y}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] ?? pts[i];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[i + 2] ?? p2;
    const c1x = p1.x + (p2.x - p0.x) / 6;
    const c1y = p1.y + (p2.y - p0.y) / 6;
    const c2x = p2.x - (p3.x - p1.x) / 6;
    const c2y = p2.y - (p3.y - p1.y) / 6;
    d += ` C${c1x.toFixed(1)},${c1y.toFixed(1)} ${c2x.toFixed(1)},${c2y.toFixed(1)} ${p2.x.toFixed(1)},${p2.y.toFixed(1)}`;
  }
  return d;
}

/**
 * "Our Growth" live line chart: lines draw in from the left with point markers,
 * a soft area fill, legend top-left, stacked stat chips on the right and a pulsing
 * live point on the latest month. Hover/tap a month to read its values.
 */
export default function GrowthChart({ data }: { data: GrowthPoint[] }) {
  const ref = useRef<HTMLDivElement>(null);
  const [play, setPlay] = useState(false);
  const [hover, setHover] = useState<number | null>(null);
  const [chip, setChip] = useState<'total' | 'active' | 'missions'>('active');

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (typeof IntersectionObserver === 'undefined') {
      setPlay(true);
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setPlay(true);
          io.disconnect();
        }
      },
      { threshold: 0.3 }
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const geo = useMemo(() => {
    const max = Math.max(...data.map((d) => d.totalMembers)) * 1.12;
    const step = (W - PAD.l - PAD.r) / Math.max(1, data.length - 1);
    const x = (i: number) => PAD.l + i * step;
    const y = (v: number) => PAD.t + (H - PAD.t - PAD.b) * (1 - v / max);
    const total = data.map((d, i) => ({ x: x(i), y: y(d.totalMembers) }));
    const active = data.map((d, i) => ({ x: x(i), y: y(d.activeVolunteers) }));
    const base = H - PAD.b;
    const totalPath = smooth(total);
    const activePath = smooth(active);
    const area = `${totalPath} L${total[total.length - 1].x},${base} L${total[0].x},${base} Z`;
    const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => ({ v: Math.round((max * f) / 10) * 10, y: y(max * f) }));
    return { total, active, totalPath, activePath, area, ticks, x, step, base };
  }, [data]);

  const last = data[data.length - 1];
  const first = data[0];
  const growth = (a: number, b: number) => Math.round(((b - a) / Math.max(1, a)) * 100);
  const h = hover !== null ? data[hover] : null;

  return (
    <div ref={ref} className={`gc${play ? ' is-play' : ''}`}>
      <div className="gc-top">
        <ul className="gc-legend">
          <li className="is-active">
            <i /> Active volunteers <b><SnapNumber value={last.activeVolunteers} /></b>
          </li>
          <li className="is-total">
            <i /> Total members <b><SnapNumber value={last.totalMembers} /></b>
          </li>
          <li className="gc-live">
            <span /> Live
          </li>
        </ul>
      </div>

      <div className="gc-body">
        <div
          className="gc-plot"
          onPointerLeave={() => setHover(null)}
          onPointerMove={(e) => {
            const r = e.currentTarget.getBoundingClientRect();
            const sx = ((e.clientX - r.left) / r.width) * W;
            const i = Math.round((sx - PAD.l) / geo.step);
            setHover(Math.max(0, Math.min(data.length - 1, i)));
          }}
        >
          <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Monthly growth of total members and active volunteers">
            <defs>
              <linearGradient id="gc-area" x1="0" y1="0" x2="0" y2="1">
                <stop className="gc-stop-a" offset="0%" stopColor="#c7d7f5" stopOpacity="0.85" />
                <stop className="gc-stop-b" offset="100%" stopColor="#e6edf9" stopOpacity="0.35" />
              </linearGradient>
            </defs>

            {geo.ticks.map((t) => (
              <g key={t.y}>
                <line x1={PAD.l} x2={W - PAD.r} y1={t.y} y2={t.y} className="gc-grid" />
                <text x={PAD.l - 8} y={t.y + 4} className="gc-axis" textAnchor="end">
                  {t.v}
                </text>
              </g>
            ))}
            {data.map((d, i) => (
              <text key={d.month} x={geo.x(i)} y={H - 10} className="gc-axis" textAnchor="middle">
                {d.month.replace(/ (\d{2})(\d{2})$/, " '$2")}
              </text>
            ))}

            <path d={geo.area} className="gc-area" fill="url(#gc-area)" />
            <path d={geo.totalPath} className="gc-line is-total" pathLength={1} />
            <path d={geo.activePath} className="gc-line is-active" pathLength={1} />

            {hover !== null && <line x1={geo.x(hover)} x2={geo.x(hover)} y1={PAD.t} y2={geo.base} className="gc-guide" />}

            {geo.total.map((p, i) => (
              <circle key={`t${i}`} cx={p.x} cy={p.y} r={hover === i ? 5 : 3.5} className="gc-dot is-total" style={{ animationDelay: `${0.1 + i * 0.05}s` }} />
            ))}
            {geo.active.map((p, i) => (
              <circle key={`a${i}`} cx={p.x} cy={p.y} r={hover === i ? 5 : 3.5} className="gc-dot is-active" style={{ animationDelay: `${0.14 + i * 0.05}s` }} />
            ))}

            {/* live pulse on the latest point */}
            <circle cx={geo.active[geo.active.length - 1].x} cy={geo.active[geo.active.length - 1].y} r={6} className="gc-pulse" />
          </svg>

          {h && hover !== null && (
            <div className="gc-tip" style={{ left: `${(geo.x(hover) / W) * 100}%` }}>
              <strong>{h.month}</strong>
              <span>
                <i className="is-active" /> {h.activeVolunteers} active
              </span>
              <span>
                <i className="is-total" /> {h.totalMembers} members
              </span>
              <span>
                <i className="is-missions" /> {h.missions} missions
              </span>
            </div>
          )}
        </div>

        <div className="gc-chips" role="tablist" aria-label="Growth summary">
          <button type="button" role="tab" aria-selected={chip === 'total'} className={chip === 'total' ? 'is-on' : ''} onClick={() => setChip('total')}>
            <span>
              <i className="dot is-green" /> <SnapNumber value={last.totalMembers} delayMs={0} />
            </span>
            <small>Total members · +{growth(first.totalMembers, last.totalMembers)}%</small>
          </button>
          <button type="button" role="tab" aria-selected={chip === 'active'} className={chip === 'active' ? 'is-on' : ''} onClick={() => setChip('active')}>
            <span>
              <i className="dot is-blue" /> <SnapNumber value={last.activeVolunteers} delayMs={50} />
            </span>
            <small>Active volunteers · +{growth(first.activeVolunteers, last.activeVolunteers)}%</small>
          </button>
          <button type="button" role="tab" aria-selected={chip === 'missions'} className={chip === 'missions' ? 'is-on' : ''} onClick={() => setChip('missions')}>
            <span>
              <i className="dot is-orange" /> <SnapNumber value={last.missions} delayMs={100} />
            </span>
            <small>Missions completed</small>
          </button>
        </div>
      </div>
    </div>
  );
}
