import { useEffect, useMemo, useRef, useState } from 'react';
import type { LucideIcon } from 'lucide-react';
import { GraduationCap, House, Leaf, HeartPulse, ShieldCheck, Users, Scale, Sparkles, ArrowRight, Clock, CircleCheck, Flower2 } from 'lucide-react';
import { MISSIONS } from '../../data/mockData';
import type { Contribution, Pillar } from '../memberImpact';

/**
 * "Impact Mandala" — JAAGO's eight pillars as the petals of a lotus inside a Konark-style
 * sun-wheel. Each petal fills from the centre outward with that pillar's verified points;
 * empty pillars are delicate dotted outlines. When every pillar has points, the lotus is in
 * full bloom. Scrolling it into view opens the lotus petal by petal.
 */

const C = 220; // centre of the 440 × 440 drawing
const R0 = 50; // lotus core radius
const R1 = 168; // petal tip radius

/** Petal order clockwise from the top, with a heritage colour each. */
const PETALS: { pillar: Pillar; short: string; color: string; icon: LucideIcon; next: { title: string; where: string; to: 'volunteer' | 'learn' } }[] = [
  { pillar: 'Education', short: 'Education', color: '#4338ca', icon: GraduationCap, next: { title: 'Bright Minds after-school class', where: 'Khandagiri basti', to: 'volunteer' } },
  { pillar: 'Village Development', short: 'Village Dev.', color: '#b45309', icon: House, next: { title: 'Saturday lane clean-up crew', where: 'Patia, Ward 3', to: 'volunteer' } },
  { pillar: 'Environment', short: 'Environment', color: '#15803d', icon: Leaf, next: { title: 'Chandaka plantation drive', where: 'Chandaka fringe', to: 'volunteer' } },
  { pillar: 'Health', short: 'Health', color: '#be123c', icon: HeartPulse, next: { title: 'Health camp & blood donation', where: 'Tankapani village', to: 'volunteer' } },
  { pillar: 'Deliverance from Addiction', short: 'De-Addiction', color: '#0e7490', icon: ShieldCheck, next: { title: 'Anti-addiction awareness rally', where: 'Master Canteen Square', to: 'volunteer' } },
  { pillar: 'Women Empowerment', short: 'Women Empower.', color: '#db2777', icon: Users, next: { title: 'Menstrual-hygiene awareness session', where: 'with ASHA workers', to: 'volunteer' } },
  { pillar: 'Eradication of Evil Customs', short: 'Evil Customs', color: '#a16207', icon: Scale, next: { title: 'Field manual: Civic rights & RTI', where: 'Learn & Act · Field Library', to: 'learn' } },
  { pillar: 'Self-Refinement', short: 'Self-Refinement', color: '#ea580c', icon: Sparkles, next: { title: 'Daily quiz & skill bites', where: 'Learn & Act', to: 'learn' } },
];

const rad = (deg: number) => (deg * Math.PI) / 180;
const polar = (r: number, deg: number) => ({ x: C + Math.sin(rad(deg)) * r, y: C - Math.cos(rad(deg)) * r });

/** A lotus petal pointing straight up from the core (rotated into place later). */
const PETAL_PATH = `M${C},${C - R0 + 6}
  C${C + 36},${C - R0 - 6} ${C + 46},${C - 112} ${C + 20},${C - 148}
  Q${C + 8},${C - R1 + 2} ${C},${C - R1}
  Q${C - 8},${C - R1 + 2} ${C - 20},${C - 148}
  C${C - 46},${C - 112} ${C - 36},${C - R0 - 6} ${C},${C - R0 + 6}Z`;
/** Small gold petal for the inner lotus ring around the core. */
const MINI_PATH = `M${C},${C - R0 + 2} C${C + 8},${C - R0 - 4} ${C + 6},${C - R0 - 14} ${C},${C - R0 - 20} C${C - 6},${C - R0 - 14} ${C - 8},${C - R0 - 4} ${C},${C - R0 + 2}Z`;
/** A smaller back petal (sepal) between the main petals. */
const SEPAL_PATH = `M${C},${C - R0}
  C${C + 20},${C - R0 - 10} ${C + 30},${C - 100} ${C},${C - 128}
  C${C - 30},${C - 100} ${C - 20},${C - R0 - 10} ${C},${C - R0}Z`;

export default function PillarMandala({
  points,
  verified,
  onGo,
}: {
  points: Record<Pillar, number>;
  verified: Contribution[];
  onGo?: (to: 'volunteer' | 'learn') => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const values = PETALS.map((p) => points[p.pillar] ?? 0);
  const total = values.reduce((a, b) => a + b, 0);
  const max = Math.max(60, ...values);
  const strongest = values.indexOf(Math.max(...values));
  const [active, setActive] = useState(strongest);
  const fullBloom = values.every((v) => v > 0);
  const filled = values.filter((v) => v > 0).length;

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(
      ([e]) => {
        if (e.isIntersecting) {
          setOpen(true);
          io.disconnect();
        }
      },
      { threshold: 0.35 }
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const detail = useMemo(() => {
    const p = PETALS[active];
    const list = verified.filter((c) => (c.pillar ?? 'Self-Refinement') === p.pillar);
    const mission = MISSIONS.find((m) => m.pillar.toLowerCase().startsWith(p.pillar.split(' ')[0].toLowerCase()));
    return {
      ...p,
      pts: values[active],
      count: list.length,
      hours: list.reduce((n, c) => n + c.hours, 0),
      next: mission ? { title: mission.title, where: mission.location, to: 'volunteer' as const } : p.next,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, verified, values.join(',')]);

  const ActiveIcon = detail.icon;

  return (
    <div className={`pm${open ? ' is-open' : ''}${fullBloom ? ' is-full' : ''}`} ref={ref}>
      <div className="pm-art">
        <svg viewBox="-84 -6 608 452" role="img" aria-label={`Impact mandala: ${filled} of 8 pillars active, ${total} points in total`}>
          <defs>
            <radialGradient id="pm-core" cx="50%" cy="42%" r="60%">
              <stop offset="0%" stopColor="#fff7d6" />
              <stop offset="55%" stopColor="#fcd34d" />
              <stop offset="100%" stopColor="#d97706" />
            </radialGradient>
            <radialGradient id="pm-aura" cx="50%" cy="50%" r="50%">
              <stop offset="55%" stopColor="#fde68a" stopOpacity="0.25" />
              <stop offset="100%" stopColor="#fde68a" stopOpacity="0" />
            </radialGradient>
            {PETALS.map((p, i) => (
              <linearGradient key={p.pillar} id={`pm-g${i}`} x1="0" y1="1" x2="0" y2="0" gradientUnits="objectBoundingBox">
                <stop offset="0%" stopColor={p.color} stopOpacity="0.95" />
                <stop offset="100%" stopColor={p.color} stopOpacity="0.55" />
              </linearGradient>
            ))}
            {PETALS.map((_, i) => (
              <clipPath key={i} id={`pm-clip${i}`}>
                <circle
                  className="pm-fillr"
                  cx={C}
                  cy={C}
                  r={R1 + 2}
                  style={{ transform: `scale(${open && values[i] ? (R0 + (R1 - R0) * Math.min(1, values[i] / max)) / (R1 + 2) : R0 / (R1 + 2)})`, transitionDelay: `${900 + i * 110}ms` }}
                />
              </clipPath>
            ))}
          </defs>

          {/* sun-wheel: aura, dotted rings, Konark spokes, outer petal border */}
          <circle cx={C} cy={C} r={212} fill="url(#pm-aura)" />
          <g className="pm-wheel">
            <circle cx={C} cy={C} r={196} className="pm-ring is-dot" />
            <circle cx={C} cy={C} r={186} className="pm-ring" />
            {Array.from({ length: 24 }, (_, k) => {
              const a = polar(176, k * 15);
              const b = polar(186, k * 15);
              return <line key={k} x1={a.x} y1={a.y} x2={b.x} y2={b.y} className="pm-spoke" />;
            })}
            {Array.from({ length: 48 }, (_, k) => {
              const p = polar(181, k * 7.5);
              return <circle key={`l${k}`} cx={p.x} cy={p.y} r={4.2} className="pm-lace" />;
            })}
            {Array.from({ length: 32 }, (_, k) => {
              const p = polar(204, k * 11.25);
              return <circle key={`b${k}`} cx={p.x} cy={p.y} r={k % 2 ? 2 : 3.2} className="pm-bead" />;
            })}
          </g>

          {/* Konark wheel: eight great spokes with their beads, behind the lotus */}
          <g className="pm-konark">
            {Array.from({ length: 8 }, (_, k) => {
              const a = polar(R0, k * 45 + 22.5);
              const b = polar(186, k * 45 + 22.5);
              const m = polar(150, k * 45 + 22.5);
              return (
                <g key={k}>
                  <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} />
                  <circle cx={m.x} cy={m.y} r={5} />
                  <circle cx={m.x} cy={m.y} r={1.8} className="is-dot" />
                </g>
              );
            })}
            <circle cx={C} cy={C} r={132} className="pm-konark__rim" />
          </g>

          {/* back petals (sepals) between the pillars */}
          {PETALS.map((_, i) => (
            <g key={`s${i}`} transform={`rotate(${i * 45 + 22.5} ${C} ${C})`}>
              <path d={SEPAL_PATH} className="pm-sepal" style={{ animationDelay: `${i * 70}ms` }} />
            </g>
          ))}

          {/* the eight pillar petals */}
          {PETALS.map((p, i) => {
            const v = values[i];
            const on = active === i;
            return (
              <g key={p.pillar} transform={`rotate(${i * 45} ${C} ${C})`}>
                <g
                  className={`pm-petal${v ? '' : ' is-empty'}${on ? ' is-on' : ''}`}
                  style={{ ['--c' as string]: p.color, animationDelay: `${300 + i * 90}ms` }}
                  tabIndex={0}
                  role="button"
                  aria-label={`${p.pillar}: ${v} points`}
                  onPointerEnter={() => setActive(i)}
                  onFocus={() => setActive(i)}
                  onClick={() => setActive(i)}
                >
                  <path d={PETAL_PATH} className="pm-petal__base" />
                  <path d={PETAL_PATH} className="pm-petal__fill" fill={`url(#pm-g${i})`} clipPath={`url(#pm-clip${i})`} />
                  <path d={`M${C},${C - R0 + 10} L${C},${C - R1 + 14}`} className="pm-petal__vein" />
                  <path d={PETAL_PATH} className="pm-petal__edge" />
                </g>
              </g>
            );
          })}

          {/* petal labels */}
          {PETALS.map((p, i) => {
            const l = polar(218, i * 45);
            return (
              <text key={`t${i}`} x={l.x} y={l.y + 4} textAnchor={Math.abs(l.x - C) < 6 ? 'middle' : l.x > C ? 'start' : 'end'} className={`pm-label${active === i ? ' is-on' : ''}`}>
                {p.short}
              </text>
            );
          })}

          {/* inner ring of small gold petals */}
          <g className="pm-inner">
            {Array.from({ length: 16 }, (_, k) => (
              <path key={k} d={MINI_PATH} transform={`rotate(${k * 22.5 + 11.25} ${C} ${C})`} />
            ))}
          </g>

          {/* lotus core */}
          <g className="pm-core">
            <circle cx={C} cy={C} r={R0 - 4} fill="url(#pm-core)" />
            <circle cx={C} cy={C} r={R0 - 10} className="pm-core__ring" />
            {Array.from({ length: 12 }, (_, k) => {
              const p = polar(R0 - 16, k * 30);
              return <circle key={k} cx={p.x} cy={p.y} r={1.6} className="pm-seed" />;
            })}
            <text x={C} y={C + 2} textAnchor="middle" className="pm-total">
              {total}
            </text>
            <text x={C} y={C + 16} textAnchor="middle" className="pm-total__sub">
              pts total
            </text>
          </g>
        </svg>
      </div>

      <aside className="pm-side">
        <p className="pm-quote">“A balanced life awakens every corner of society.”</p>
        <div className="pm-card" style={{ ['--c' as string]: detail.color }} key={active} aria-live="polite">
          <header>
            <span className="pm-card__icon">
              <ActiveIcon size={20} />
            </span>
            <div>
              <small>Pillar</small>
              <strong>{detail.pillar}</strong>
            </div>
          </header>
          <div className="pm-card__stats">
            <div>
              <b>{detail.pts}</b>
              <span>verified points</span>
            </div>
            <div>
              <b>{detail.count}</b>
              <span>{detail.count === 1 ? 'activity' : 'activities'}</span>
            </div>
            <div>
              <b>{detail.hours}</b>
              <span>hours</span>
            </div>
          </div>
          <div className="pm-card__next">
            <small>{detail.pts ? 'Keep it growing' : 'Begin this petal'}</small>
            <strong>{detail.next.title}</strong>
            <span>
              <Clock size={12} /> {detail.next.where}
            </span>
            {onGo && (
              <button className="mdx-btn" onClick={() => onGo(detail.next.to)}>
                {detail.next.to === 'learn' ? 'Open Learn & Act' : 'Join a drive'} <ArrowRight size={15} />
              </button>
            )}
          </div>
        </div>
        <div className="pm-chips" role="group" aria-label="Pillars">
          {PETALS.map((p, i) => (
            <button key={p.pillar} className={`${active === i ? 'is-on' : ''}${values[i] ? ' has-pts' : ''}`} style={{ ['--c' as string]: p.color }} onClick={() => setActive(i)} onPointerEnter={() => setActive(i)}>
              <i /> {p.short}
            </button>
          ))}
        </div>
        <p className={`pm-bloom${fullBloom ? ' is-full' : ''}`}>
          {fullBloom ? (
            <>
              <Flower2 size={15} /> Full bloom — every pillar has your work in it.
            </>
          ) : (
            <>
              <CircleCheck size={15} /> {filled} of 8 petals open · fill the rest for a full bloom
            </>
          )}
        </p>
      </aside>
    </div>
  );
}
