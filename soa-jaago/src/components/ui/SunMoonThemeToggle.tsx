import * as React from 'react';
import { Moon, Sun } from 'lucide-react';
import { useTheme } from '../../lib/theme';
import './SunMoonThemeToggle.css';

/**
 * Sun / moon theme toggle — the two bodies ride an arc like a sky dome and the button's
 * sky cross-fades between day and night. Ported from the Tailwind original to plain CSS and
 * driven by next-themes (the single source of truth): this component never touches the
 * <html> class or localStorage itself.
 */
type Theme = 'light' | 'dark';
type CelestialBody = { side: -1 | 1; spin: number };

const MOON: CelestialBody = { side: -1, spin: 25 };
const SUN: CelestialBody = { side: 1, spin: 120 };
const ARC_RADIUS = 115;
const QUARTER_TURN = Math.PI / 2;
const KEYFRAME_STEPS = 30;
const SKY_EASING = 'cubic-bezier(0.65, 0, 0.35, 1)';
const STARS = [
  { x: 24, y: 22, r: 1.6, t: 2100 },
  { x: 66, y: 16, r: 1.2, t: 2600 },
  { x: 80, y: 42, r: 1.8, t: 1900 },
  { x: 38, y: 58, r: 1.1, t: 2900 },
  { x: 58, y: 74, r: 1.4, t: 2300 },
  { x: 14, y: 72, r: 1.2, t: 2500 },
];

const arcPoint = (side: number, angle: number) => ({ x: side * ARC_RADIUS * Math.sin(angle), y: ARC_RADIUS * (1 - Math.cos(angle)) });
const easeInCubic = (t: number) => t * t * t;
const easeOutBack = (t: number) => 1 + 2.4 * (t - 1) ** 3 + 1.4 * (t - 1) ** 2;
const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function settingKeyframes({ side, spin }: CelestialBody): Keyframe[] {
  return Array.from({ length: KEYFRAME_STEPS + 1 }, (_, i) => {
    const t = i / KEYFRAME_STEPS;
    const travelled = easeInCubic(t);
    const { x, y } = arcPoint(side, travelled * QUARTER_TURN);
    return { offset: t, transform: `translate(${x}%, ${y}%) rotate(${side * spin * travelled}deg)`, opacity: t < 0.55 ? 1 : (1 - t) / 0.45 };
  });
}
function risingKeyframes({ side, spin }: CelestialBody): Keyframe[] {
  return Array.from({ length: KEYFRAME_STEPS + 1 }, (_, i) => {
    const t = i / KEYFRAME_STEPS;
    const remaining = 1 - easeOutBack(t);
    const { x, y } = arcPoint(side, remaining * QUARTER_TURN);
    return { offset: t, transform: `translate(${x}%, ${y}%) rotate(${side * spin * remaining}deg) scale(${1 - 0.28 * remaining})`, opacity: Math.min(1, t / 0.3) };
  });
}
const KEYFRAMES = {
  moonSets: settingKeyframes(MOON),
  moonRises: risingKeyframes(MOON),
  sunSets: settingKeyframes(SUN),
  sunRises: risingKeyframes(SUN),
};

/** Fade page colours over the swap. A static stylesheet class — no generated CSS text. */
let fadeTimer = 0;
function fadePage(duration: number) {
  if (duration <= 0 || reducedMotion()) return;
  const root = document.documentElement;
  root.style.setProperty('--theme-fade', `${duration}ms`);
  root.classList.add('theme-fading');
  window.clearTimeout(fadeTimer);
  fadeTimer = window.setTimeout(() => root.classList.remove('theme-fading'), duration + 100);
}

function swapBodies(moon: HTMLElement | null, sun: HTMLElement | null, night: HTMLElement | null, day: HTMLElement | null, flight: { current: Animation[] }, next: Theme, duration: number) {
  // Toggling again mid-flight plays the running swap backwards from where it is.
  if (flight.current.length > 0) {
    for (const a of flight.current) a.reverse();
    return;
  }
  if (!moon || !sun || typeof moon.animate !== 'function' || reducedMotion()) return;
  const toLight = next === 'light';
  const setting = (toLight ? moon : sun).animate(toLight ? KEYFRAMES.moonSets : KEYFRAMES.sunSets, { duration: duration * 0.65, fill: 'both' });
  const rising = (toLight ? sun : moon).animate(toLight ? KEYFRAMES.sunRises : KEYFRAMES.moonRises, { duration: duration * 0.64, delay: duration * 0.36, fill: 'both' });
  const pair = [setting, rising];
  if (night && day) {
    const opts = { duration, easing: SKY_EASING, fill: 'both' as const };
    pair.push(
      night.animate([{ opacity: toLight ? 1 : 0 }, { opacity: toLight ? 0 : 1 }], opts),
      day.animate([{ opacity: toLight ? 0 : 1 }, { opacity: toLight ? 1 : 0 }], opts)
    );
  }
  flight.current = pair;
  Promise.all(pair.map((a) => a.finished)).then(
    () => {
      if (flight.current !== pair) return;
      flight.current = [];
      for (const a of pair) a.cancel();
    },
    (error: unknown) => {
      if (!(error instanceof DOMException && error.name === 'AbortError')) throw error;
    }
  );
}

export default function SunMoonThemeToggle({ size = 40, duration = 1740, className = '' }: { size?: number; duration?: number; className?: string }) {
  const { resolvedTheme, setTheme } = useTheme();
  const [mounted, setMounted] = React.useState(false);
  const theme: Theme = resolvedTheme === 'dark' ? 'dark' : 'light';
  const moonRef = React.useRef<HTMLSpanElement>(null);
  const sunRef = React.useRef<HTMLSpanElement>(null);
  const nightRef = React.useRef<HTMLSpanElement>(null);
  const dayRef = React.useRef<HTMLSpanElement>(null);
  const flight = React.useRef<Animation[]>([]);
  const committed = React.useRef({ theme, mounted });

  React.useEffect(() => setMounted(true), []);

  React.useLayoutEffect(() => {
    const before = committed.current;
    committed.current = { theme, mounted };
    if (before.mounted && before.theme !== theme) swapBodies(moonRef.current, sunRef.current, nightRef.current, dayRef.current, flight, theme, duration);
  }, [theme, mounted, duration]);

  React.useEffect(() => {
    const night = nightRef.current;
    if (!night || reducedMotion() || typeof night.animate !== 'function') return;
    const twinkles = [...night.querySelectorAll<HTMLElement>('[data-star]')].map((star, i) =>
      star.animate([{ opacity: 0.35 }, { opacity: 1 }, { opacity: 0.35 }], { duration: STARS[i]?.t ?? 2400, delay: -i * 530, iterations: Infinity, easing: 'ease-in-out' })
    );
    return () => twinkles.forEach((a) => a.cancel());
  }, []);

  React.useEffect(() => {
    const pending = flight;
    return () => {
      for (const a of pending.current) a.cancel();
    };
  }, []);

  const toggle = () => {
    const next: Theme = theme === 'dark' ? 'light' : 'dark';
    fadePage(duration);
    setTheme(next);
  };

  const resting = (body: CelestialBody, visible: boolean): React.CSSProperties => ({
    transform: visible ? 'none' : `translate(${body.side * ARC_RADIUS}%, ${ARC_RADIUS}%)`,
    opacity: mounted && visible ? 1 : 0,
  });

  return (
    <button
      type="button"
      className={`smt ${className}`}
      data-state={theme}
      aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
      title={theme === 'dark' ? 'Light mode' : 'Dark mode'}
      style={{ width: size, height: size }}
      onClick={toggle}
    >
      <span ref={nightRef} aria-hidden className="smt__sky smt__sky--night" style={{ opacity: mounted ? (theme === 'dark' ? 1 : 0) : 0 }}>
        {STARS.map((s, i) => (
          <span key={i} data-star className="smt__star" style={{ left: `${s.x}%`, top: `${s.y}%`, width: s.r * 2, height: s.r * 2 }} />
        ))}
      </span>
      <span ref={dayRef} aria-hidden className="smt__sky smt__sky--day" style={{ opacity: mounted ? (theme === 'light' ? 1 : 0) : 0 }} />
      <span ref={moonRef} aria-hidden className="smt__body smt__body--moon" style={resting(MOON, theme === 'dark')}>
        <Moon size={size / 2} fill="currentColor" />
      </span>
      <span ref={sunRef} aria-hidden className="smt__body smt__body--sun" style={resting(SUN, theme === 'light')}>
        <Sun size={size / 2} />
      </span>
    </button>
  );
}
