// Based on the AI Toolkit by NinA AI Agency, https://www.nina-ai.nl/en/toolkit/cinematic/meekijk-uil
// Ported to TypeScript + plain CSS (no Tailwind) for SOA JAAGO. Added: `nudge` prop (ruffles when
// it changes — used when a quiz answer is picked) and a speech bubble for the coach line.
import { useEffect, useId, useRef, useSyncExternalStore } from 'react';
import './OwlCoach.css';

const RM = '(prefers-reduced-motion: reduce)';
const subRM = (cb: () => void) => {
  const mq = window.matchMedia(RM);
  mq.addEventListener('change', cb);
  return () => mq.removeEventListener('change', cb);
};
const getRM = () => window.matchMedia(RM).matches;

const B = 1100;
const H = 440;
const HEAD = { x: 550, y: 160 };
const NECK = { x: 550, y: 238 };
const EYES = [
  { x: 507, y: 162, side: -1 },
  { x: 593, y: 162, side: 1 },
];
const IRIS = 28;
const LID_OPEN = 70;
const SHIFT = { x: 30, y: 14 };
const LAYER = { back: 0.12, tufts: 0.28, feathers: 0.45, disc: 0.62, eyes: 0.8, beak: 1 };
const IDLE_AFTER = 2500;
const MOON = { x: 694, y: 90, r: 34 };
const CLOUDS = [
  { x: 60, y: 108, v: 9, s: 1 },
  { x: 760, y: 50, v: 5, s: 0.7 },
];
const LOOSE = [
  { x: 470, y: 282, side: -1 },
  { x: 630, y: 258, side: 1 },
];

const r1 = (v: number) => Math.round(v * 10) / 10;
const n2 = (v: number) => v.toFixed(2);

function seq(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const STARS = (() => {
  const rnd = seq(7);
  const list: { x: number; y: number; r: number; o: number; v: number; f: number; tw: boolean }[] = [];
  while (list.length < 70) {
    const x = Math.round(rnd() * B);
    const y = Math.round(rnd() * 310);
    const r = r1(0.5 + rnd() * 1.1);
    const o = r1(0.3 + rnd() * 0.6);
    const v = r1(0.8 + rnd() * 2.2);
    const f = r1(rnd() * 6.28);
    const tw = rnd() < 0.45;
    if ((x - MOON.x) ** 2 + (y - MOON.y) ** 2 < 64 * 64) continue;
    list.push({ x, y, r, o, v, f, tw });
  }
  return list;
})();
const SPARKS = [
  { x: 186, y: 72, s: 1, v: 1.3, f: 0.4 },
  { x: 412, y: 34, s: 0.7, v: 1.9, f: 2.1 },
  { x: 936, y: 138, s: 0.9, v: 1.1, f: 4.2 },
  { x: 846, y: 228, s: 0.55, v: 2.4, f: 1.2 },
];
const spark = (x: number, y: number, s: number) => {
  const a = r1(7 * s);
  const b = r1(1.3 * s);
  return `M${x} ${y - a}L${x + b} ${y - b}L${x + a} ${y}L${x + b} ${y + b}L${x} ${y + a}L${x - b} ${y + b}L${x - a} ${y}L${x - b} ${y - b}Z`;
};
function forest(seed: number, base: number, low: number, high: number, wide: number) {
  const rnd = seq(seed);
  let x = -160;
  let d = `M${x} ${H}L${x} ${base}`;
  while (x < B + 160) {
    const w = wide * (0.7 + rnd() * 0.6);
    const top = base - (low + rnd() * (high - low));
    d += `L${r1(x + w / 2)} ${r1(top)}L${r1(x + w)} ${base}`;
    x += w;
  }
  return `${d}L${r1(x)} ${H}Z`;
}
const FOREST_FAR = forest(11, 404, 12, 42, 22);
const FOREST_NEAR = forest(23, 428, 20, 60, 30);
function ticks(cx: number, cy: number, inner: number, outer: number, n: number, skip?: (a: number) => boolean) {
  let d = '';
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    if (skip?.(a)) continue;
    const c = Math.cos(a);
    const s = Math.sin(a);
    d += `M${r1(cx + c * inner)} ${r1(cy + s * inner)}L${r1(cx + c * outer)} ${r1(cy + s * outer)}`;
  }
  return d;
}
const RAYS = EYES.map((o) => ticks(o.x, o.y, 37, 47, 26, (a) => Math.cos(a) * o.side < -0.55));
const FIBRES = EYES.map((o) => ticks(o.x, o.y, 12, 26, 20));

const BRANCH_TOP = 'M-40 372C160 352 360 362 550 352C740 342 920 324 1140 312';
const BRANCH = `${BRANCH_TOP}L1140 340C920 354 740 372 550 378C360 384 160 380 -40 400Z`;
const BODY = 'M550 176C612 176 640 230 640 284C640 336 602 366 550 366C498 366 460 336 460 284C460 230 488 176 550 176Z';
const BELLY = 'M550 214C590 214 608 254 608 292C608 330 584 356 550 356C516 356 492 330 492 292C492 254 510 214 550 214Z';
const WINGS = [
  { shape: 'M470 228C444 254 440 318 478 362C496 340 504 296 496 250C492 236 482 228 470 228Z', feathers: 'M454 300Q464 306 474 300M458 322Q468 328 478 322M465 343Q473 349 481 343', pivot: { x: 486, y: 236 } },
  { shape: 'M630 228C656 254 660 318 622 362C604 340 596 296 604 250C608 236 618 228 630 228Z', feathers: 'M646 300Q636 306 626 300M642 322Q632 328 622 322M635 343Q627 349 619 343', pivot: { x: 614, y: 236 } },
];
const BELLY_ROWS = [
  { y: 250, xs: [532, 550, 568] },
  { y: 270, xs: [523, 541, 559, 577] },
  { y: 290, xs: [514, 532, 550, 568, 586] },
  { y: 310, xs: [523, 541, 559, 577] },
  { y: 330, xs: [532, 550, 568] },
];
const BELLY_V = BELLY_ROWS.flatMap((row) => row.xs.map((x) => `M${x - 6} ${row.y - 2}Q${x} ${row.y + 4} ${x + 6} ${row.y - 2}`)).join('');
const HEAD_SHAPE = 'M550 66C616 66 664 100 664 160C664 212 618 250 550 250C482 250 436 212 436 160C436 100 484 66 550 66Z';
const CAP = 'M446 136C458 100 500 80 550 80C600 80 642 100 654 136C624 122 590 124 550 150C510 124 476 122 446 136Z';
const DISC = 'M550 138.5A50 50 0 1 0 550 189.5A50 50 0 1 0 550 138.5Z';
const SPECKS = [[500, 104], [526, 94], [552, 90], [578, 95], [604, 105], [486, 120], [514, 112], [540, 106], [564, 106], [588, 113], [616, 121]];
const CLOUD = 'M0 20C30 4 70 6 96 14C120 2 170 0 196 16C230 12 262 20 280 28C200 34 90 34 0 28Z';
const lidPath = (x: number, y: number) => `M${x - 40} ${y - 110}H${x + 40}V${y + 28}Q${x} ${y + 50} ${x - 40} ${y + 28}Z`;

/**
 * Owl on a branch in a moonlit night. Layered parallax head turns toward the cursor,
 * pupils follow it, eyelids blink (sometimes a wink). Click — or change `nudge` — and it
 * ruffles its feathers and snaps its head the other way.
 */
export default function OwlCoach({ height = 260, nudge = 0, say, label = 'Owl coach' }: { height?: number; nudge?: number; say?: string; label?: string }) {
  const reduce = useSyncExternalStore(subRM, getRM, () => false);
  const box = useRef<HTMLDivElement>(null);
  const st = useRef({ x: 0, y: 0, last: -1e9, seen: false, click: -1e9, snapSide: 1, kx: 0 });
  const id = useId().replace(/[^a-zA-Z0-9]/g, '');
  const nm = (p: string) => `owl-${id}-${p}`;
  const url = (p: string) => `url(#${nm(p)})`;

  const ruffle = () => {
    const s = st.current;
    s.click = performance.now();
    s.snapSide = s.kx > 0.05 ? -1 : s.kx < -0.05 ? 1 : Math.random() < 0.5 ? -1 : 1;
  };

  const firstNudge = useRef(true);
  useEffect(() => {
    if (firstNudge.current) {
      firstNudge.current = false;
      return;
    }
    ruffle();
  }, [nudge]);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const part = <T extends Element = SVGElement>(n: string) => el.querySelector<T>(`[data-part="${n}"]`);
    const set = (t: Element | null, tr: string) => t?.setAttribute('transform', tr);
    const head = part('head');
    const layers = { back: part('back'), tufts: part('tufts'), feathers: part('feathers'), disc: part('disc'), beak: part('beak') };
    const body = part('body');
    const wings = WINGS.map((_, i) => part(`wing-${i}`));
    const sky = part<HTMLElement>('sky');
    const woods = part<HTMLElement>('woods');
    const clouds = CLOUDS.map((_, i) => part(`cloud-${i}`));
    const loose = LOOSE.map((_, i) => part(`loose-${i}`));
    const eyes = EYES.map((e, i) => ({ ...e, g: part(`eye-${i}`), pupil: part(`pupil-${i}`), glint: part(`glint-${i}`), lid: part(`lid-${i}`), px: 0, py: 0, r: 13, rest: 0.12 }));
    const twinkles = Array.from(el.querySelectorAll<SVGElement>('[data-tw]')).map((star) => {
      const [o, v, f] = (star.getAttribute('data-tw') ?? '1 1 0').split(' ').map(Number);
      return { star, o, v, f };
    });

    const s = st.current;
    const begin = performance.now();
    let kx = 0;
    let ky = 0;
    let tilt = 0;
    let raf = 0;
    let prev = begin;
    let visible = false;
    let nextBlink = begin + 1200 + Math.random() * 2500;
    let blinkStart = -1e9;
    let blinkEye = 2;
    let seenClick = s.click;
    let looseOn = false;
    if (reduce) for (const t of twinkles) t.star.setAttribute('opacity', String(t.o));

    const tick = (now: number) => {
      raf = requestAnimationFrame(tick);
      const dt = Math.min(64, Math.max(1, now - prev));
      prev = now;
      const t = (now - begin) / 1000;
      const ease = (b: number) => 1 - Math.pow(1 - b, dt / 16.67);
      const r = el.getBoundingClientRect();
      const sc = Math.max(r.width / B, r.height / H);
      const ox = r.left + (r.width - B * sc) / 2;
      const oy = r.top + (r.height - H * sc) / 2;
      const idle = !s.seen || now - s.last > IDLE_AFTER;
      let tx = (s.x - ox) / sc;
      let ty = (s.y - oy) / sc;
      if (idle) {
        tx = HEAD.x + Math.sin(t * 0.37) * 300 + Math.sin(t * 0.83 + 1.3) * 110;
        ty = HEAD.y + 40 + Math.sin(t * 0.51 + 0.6) * 120;
      }
      if (s.click !== seenClick) {
        seenClick = s.click;
        blinkStart = now;
        blinkEye = 2;
      }
      const since = (now - s.click) / 1000;
      const snap = !reduce && since > 0.22 && since < 1.2;
      if (snap) {
        tx = HEAD.x + s.snapSide * 700;
        ty = HEAD.y - 30;
      }
      const dist = Math.hypot(tx - HEAD.x, ty - HEAD.y);
      const near = idle || snap ? 0 : Math.min(1, Math.max(0, 1 - (dist - 90) / 300));
      if (!reduce) {
        const k = ease(snap ? 0.3 : 0.08);
        kx += (Math.tanh((tx - HEAD.x) / 280) - kx) * k;
        ky += (Math.tanh((ty - HEAD.y) / 220) - ky) * k;
        tilt += ((idle ? Math.sin(t * 0.6) * 6 : -near * 8) - tilt) * ease(0.05);
      }
      s.kx = kx;

      const shake = !reduce && since < 1.2 ? 0.085 * Math.exp(-since * 4) * Math.sin(since * Math.PI * 6.6) : 0;
      const breath = reduce ? 0 : Math.sin(t * 1.6) * 0.008;
      set(body, `translate(550 366) scale(${n2(1 + shake * 0.8)} ${n2(1 - shake + breath)}) translate(-550 -366)`);
      wings.forEach((w, i) => {
        const p = WINGS[i].pivot;
        set(w, `rotate(${n2((i ? 1 : -1) * shake * 110)} ${p.x} ${p.y})`);
      });
      set(head, `translate(${n2(kx * 4)} ${n2(ky * 3 + (shake - breath) * 190)}) rotate(${n2(kx * 7 + tilt + shake * 30)} ${NECK.x} ${NECK.y})`);
      const lx = kx * SHIFT.x;
      const ly = ky * SHIFT.y;
      set(layers.back, `translate(${n2(lx * LAYER.back)} ${n2(ly * LAYER.back)})`);
      set(layers.tufts, `translate(${n2(lx * LAYER.tufts)} ${n2(-ly * LAYER.tufts)})`);
      set(layers.feathers, `translate(${n2(lx * LAYER.feathers)} ${n2(ly * LAYER.feathers)})`);
      set(layers.disc, `translate(${n2(lx * LAYER.disc)} ${n2(ly * LAYER.disc)})`);
      set(layers.beak, `translate(${n2(lx)} ${n2(ly)})`);

      if (now > nextBlink) {
        blinkStart = now;
        const c = Math.random();
        blinkEye = c < 0.12 ? 0 : c < 0.24 ? 1 : 2;
        nextBlink = now + (Math.random() < 0.18 ? 280 : 2600 + Math.random() * 3800);
      }
      const bt = (now - blinkStart) / (blinkEye === 2 ? 1 : 1.8);
      const blink = bt < 70 ? bt / 70 : bt < 120 ? 1 : bt < 210 ? 1 - (bt - 120) / 90 : 0;

      eyes.forEach((e, i) => {
        const dx = lx * LAYER.eyes * (1 - 0.25 * e.side * kx);
        const dy = ly * LAYER.eyes;
        const sx = 1 - 0.16 * Math.max(0, e.side * kx);
        set(e.g, `translate(${n2(e.x + dx)} ${n2(e.y + dy)}) scale(${n2(sx)} 1) translate(${-e.x} ${-e.y})`);
        const vx = tx - (e.x + dx + kx * 4);
        const vy = ty - (e.y + dy + ky * 3);
        const ang = Math.atan2(vy, vx);
        e.r += (12.5 + 7.5 * near + (snap ? 2 : 0) - e.r) * ease(0.1);
        const out = (IRIS - e.r - 3) * Math.min(1, Math.hypot(vx, vy) / 150);
        const pv = ease(0.22);
        e.px += (Math.cos(ang) * out - e.px) * pv;
        e.py += (Math.sin(ang) * out - e.py) * pv;
        set(e.pupil, `translate(${n2(e.px)} ${n2(e.py)})`);
        e.pupil?.setAttribute('r', n2(e.r));
        set(e.glint, `translate(${n2(e.px * 0.3)} ${n2(e.py * 0.3)})`);
        const restT = snap ? 0.02 : idle ? 0.2 : 0.1 - 0.1 * near;
        e.rest += (restT - e.rest) * ease(0.08);
        const closed = Math.max(e.rest, blinkEye === 2 || blinkEye === i ? blink : 0);
        set(e.lid, `translate(0 ${n2(-(1 - closed) * LID_OPEN)})`);
      });

      if (sky) sky.style.transform = `translate3d(${n2(-kx * 10)}px, ${n2(-ky * 5)}px, 0)`;
      if (woods) woods.style.transform = `translate3d(${n2(-kx * 5)}px, ${n2(-ky * 2)}px, 0)`;
      if (!reduce) {
        CLOUDS.forEach((c, i) => {
          const lane = B + 700;
          const x = ((((c.x + 350 + t * c.v) % lane) + lane) % lane) - 350;
          set(clouds[i], `translate(${n2(x)} ${c.y}) scale(${c.s})`);
        });
        for (const tw of twinkles) tw.star.setAttribute('opacity', n2(tw.o * (0.55 + 0.45 * Math.sin(t * tw.v + tw.f))));
      }
      if (!reduce && since < 2.6) {
        looseOn = true;
        LOOSE.forEach((v, i) => {
          const tt = Math.max(0, since - 0.05 - i * 0.12);
          const x = v.x + v.side * (tt * 24 + Math.sin(tt * 3.2) * 9);
          const y = v.y + tt * 46;
          const vis = Math.min(1, tt / 0.12) * Math.max(0, 1 - tt / 2.3);
          set(loose[i], `translate(${n2(x)} ${n2(y)}) rotate(${n2(Math.sin(tt * 3.2) * 30 * v.side)})`);
          loose[i]?.setAttribute('opacity', n2(vis));
        });
      } else if (looseOn) {
        looseOn = false;
        for (const v of loose) v?.setAttribute('opacity', '0');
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
    io.observe(el);
    document.addEventListener('visibilitychange', vis);
    const point = (e: PointerEvent) => {
      s.x = e.clientX;
      s.y = e.clientY;
      s.last = performance.now();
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

  return (
    <div ref={box} className="owl" style={{ height }}>
      <div data-part="sky" aria-hidden="true" className="owl-layer is-sky">
        <svg viewBox={`0 0 ${B} ${H}`} preserveAspectRatio="xMidYMid slice">
          <defs>
            <linearGradient id={nm('sky')} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#030817" />
              <stop offset="0.45" stopColor="#0a1636" />
              <stop offset="0.8" stopColor="#152a57" />
              <stop offset="1" stopColor="#1d3566" />
            </linearGradient>
            <radialGradient id={nm('glow')}>
              <stop offset="0" stopColor="#ffe7b5" stopOpacity="0.4" />
              <stop offset="0.25" stopColor="#ffe7b5" stopOpacity="0.13" />
              <stop offset="0.55" stopColor="#ffe7b5" stopOpacity="0.04" />
              <stop offset="1" stopColor="#ffe7b5" stopOpacity="0" />
            </radialGradient>
            <radialGradient id={nm('moon')} cx="0.4" cy="0.35" r="0.7">
              <stop offset="0" stopColor="#fffdf3" />
              <stop offset="0.6" stopColor="#f6e8c2" />
              <stop offset="1" stopColor="#e2cb92" />
            </radialGradient>
          </defs>
          <rect width={B} height={H} fill={url('sky')} />
          <circle cx={MOON.x} cy={MOON.y} r={220} fill={url('glow')} />
          {STARS.map((s, i) => (
            <circle key={i} cx={s.x} cy={s.y} r={s.r} fill="#eef0ff" opacity={s.o} data-tw={s.tw ? `${s.o} ${s.v} ${s.f}` : undefined} />
          ))}
          {SPARKS.map((f, i) => (
            <path key={i} d={spark(f.x, f.y, f.s)} fill="#fffaf0" opacity={0.9} data-tw={`0.9 ${f.v} ${f.f}`} />
          ))}
          <circle cx={MOON.x} cy={MOON.y} r={MOON.r} fill={url('moon')} />
          <circle cx={MOON.x - 10} cy={MOON.y - 8} r={6} fill="#d9c28a" opacity={0.4} />
          <circle cx={MOON.x + 11} cy={MOON.y + 9} r={4.5} fill="#d9c28a" opacity={0.35} />
          <circle cx={MOON.x - 3} cy={MOON.y + 15} r={3} fill="#d9c28a" opacity={0.35} />
          {CLOUDS.map((c, i) => (
            <g key={i} data-part={`cloud-${i}`} transform={`translate(${c.x} ${c.y}) scale(${c.s})`}>
              <path d={CLOUD} fill="#a9bbe8" opacity={0.14} />
              <path d={CLOUD} fill="#ffffff" opacity={0.05} transform="translate(40 -6) scale(0.7)" />
            </g>
          ))}
        </svg>
      </div>

      <div data-part="woods" aria-hidden="true" className="owl-layer is-woods">
        <svg viewBox={`0 0 ${B} ${H}`} preserveAspectRatio="xMidYMid slice">
          <defs>
            <linearGradient id={nm('mist')} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="#7d93cf" stopOpacity="0" />
              <stop offset="1" stopColor="#7d93cf" stopOpacity="0.2" />
            </linearGradient>
          </defs>
          <path d={FOREST_FAR} fill="#12204a" />
          <rect y={320} width={B} height={120} fill={url('mist')} />
          <path d={FOREST_NEAR} fill="#070f25" />
        </svg>
      </div>

      <svg viewBox={`0 0 ${B} ${H}`} preserveAspectRatio="xMidYMid slice" className="owl-bird" role="img" aria-label={`${label}: an owl on a branch that watches your cursor`}>
        <defs>
          <radialGradient id={nm('head')} cx="0.42" cy="0.3" r="0.8">
            <stop offset="0" stopColor="#b47d50" />
            <stop offset="0.55" stopColor="#8b5735" />
            <stop offset="1" stopColor="#55311b" />
          </radialGradient>
          <radialGradient id={nm('body')} cx="0.42" cy="0.28" r="0.85">
            <stop offset="0" stopColor="#a6704a" />
            <stop offset="0.55" stopColor="#7f4c2d" />
            <stop offset="1" stopColor="#4a2a16" />
          </radialGradient>
          <radialGradient id={nm('belly')} cx="0.5" cy="0.3" r="0.8">
            <stop offset="0" stopColor="#f7ead2" />
            <stop offset="0.6" stopColor="#e7cfa6" />
            <stop offset="1" stopColor="#c9a170" />
          </radialGradient>
          <radialGradient id={nm('disc')} cx="0.5" cy="0.42" r="0.62">
            <stop offset="0" stopColor="#fdf3e0" />
            <stop offset="0.6" stopColor="#efdab5" />
            <stop offset="1" stopColor="#d6b282" />
          </radialGradient>
          <linearGradient id={nm('wing')} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#77462a" />
            <stop offset="1" stopColor="#452715" />
          </linearGradient>
          <linearGradient id={nm('tuft')} x1="0" y1="1" x2="0" y2="0">
            <stop offset="0" stopColor="#74452a" />
            <stop offset="1" stopColor="#3d2313" />
          </linearGradient>
          <radialGradient id={nm('iris')}>
            <stop offset="0" stopColor="#fff6c2" />
            <stop offset="0.38" stopColor="#ffd54f" />
            <stop offset="0.72" stopColor="#f9a21a" />
            <stop offset="1" stopColor="#bd560d" />
          </radialGradient>
          <linearGradient id={nm('irisshade')} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#461e05" stopOpacity="0.6" />
            <stop offset="0.55" stopColor="#461e05" stopOpacity="0" />
          </linearGradient>
          <linearGradient id={nm('lid')} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#a8784a" />
            <stop offset="0.75" stopColor="#d7b583" />
            <stop offset="1" stopColor="#e8cc9c" />
          </linearGradient>
          <linearGradient id={nm('beak')} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#fbd27a" />
            <stop offset="1" stopColor="#d4832a" />
          </linearGradient>
          <linearGradient id={nm('branch')} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor="#3e2c20" />
            <stop offset="1" stopColor="#1a120c" />
          </linearGradient>
          <linearGradient id={nm('leaf')} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor="#30604a" />
            <stop offset="1" stopColor="#14301f" />
          </linearGradient>
          <linearGradient id={nm('rim')} x1="0" y1="0" x2="1" y2="0.35">
            <stop offset="0.45" stopColor="#d6e2ff" stopOpacity="0" />
            <stop offset="1" stopColor="#d6e2ff" stopOpacity="0.7" />
          </linearGradient>
          <radialGradient id={nm('shadow')}>
            <stop offset="0" stopColor="#000000" stopOpacity="0.5" />
            <stop offset="1" stopColor="#000000" stopOpacity="0" />
          </radialGradient>
          {EYES.map((o, i) => (
            <clipPath key={i} id={nm(`eye${i}`)}>
              <circle cx={o.x} cy={o.y} r={IRIS} />
            </clipPath>
          ))}
        </defs>

        <path d="M532 360L538 398L550 405L562 398L568 360Z" fill="#4a2a17" />
        <path d={BRANCH} fill={url('branch')} />
        <path d={BRANCH_TOP} fill="none" stroke="#a9bcf0" strokeOpacity={0.3} strokeWidth={2.5} strokeLinecap="round" />
        <path d="M110 372q40-7 84-5M300 362q36-4 70-4M700 352q50-6 92-12M930 336q30-4 64-8" fill="none" stroke="#0f0a07" strokeOpacity={0.55} strokeWidth={2} strokeLinecap="round" />
        <ellipse cx={318} cy={368} rx={9} ry={3.5} fill="#0f0a07" opacity={0.7} />
        <g fill="none" stroke="#2b1e15" strokeLinecap="round">
          <path d="M826 340C846 320 864 300 898 276" strokeWidth={7} />
          <path d="M898 276C912 266 924 262 940 258" strokeWidth={4} />
          <path d="M250 366C232 380 214 394 186 420" strokeWidth={6} />
          <path d="M214 394C204 392 196 386 190 378" strokeWidth={3} />
          <path d="M700 348C708 336 716 328 730 320" strokeWidth={3.5} />
        </g>
        <g fill={url('leaf')} stroke="#9cc5ae" strokeOpacity={0.22} strokeWidth={1}>
          <ellipse cx={872} cy={286} rx={17} ry={7} transform="rotate(-40 872 286)" />
          <ellipse cx={916} cy={258} rx={15} ry={6} transform="rotate(-12 916 258)" />
          <ellipse cx={858} cy={312} rx={14} ry={6} transform="rotate(30 858 312)" />
          <ellipse cx={946} cy={250} rx={12} ry={5} transform="rotate(-30 946 250)" />
          <ellipse cx={198} cy={408} rx={14} ry={6} transform="rotate(50 198 408)" />
          <ellipse cx={226} cy={392} rx={13} ry={5.5} transform="rotate(-25 226 392)" />
          <ellipse cx={188} cy={374} rx={11} ry={5} transform="rotate(-60 188 374)" />
          <ellipse cx={738} cy={316} rx={11} ry={5} transform="rotate(-25 738 316)" />
        </g>
        <ellipse cx={550} cy={358} rx={78} ry={8} fill={url('shadow')} />

        <g data-part="body">
          <path d={BODY} fill={url('body')} />
          <path d={BODY} fill="none" stroke={url('rim')} strokeWidth={2.5} />
          <path d={BELLY} fill={url('belly')} />
          <path d={BELLY_V} fill="none" stroke="#b78a5a" strokeWidth={1.8} strokeLinecap="round" />
          <ellipse cx={550} cy={244} rx={104} ry={26} fill={url('shadow')} opacity={0.7} />
          {WINGS.map((w, i) => (
            <g key={i} data-part={`wing-${i}`}>
              <path d={w.shape} fill={url('wing')} />
              <path d={w.shape} fill="none" stroke={url('rim')} strokeWidth={1.5} />
              <path d={w.feathers} fill="none" stroke="#9a6842" strokeOpacity={0.75} strokeWidth={1.8} strokeLinecap="round" />
            </g>
          ))}
        </g>
        <path d="M519 349q-1 9 2 13M528 350v13M537 349q1 9-2 13M563 349q-1 9 2 13M572 350v13M581 349q1 9-2 13" fill="none" stroke="#e3a24b" strokeWidth={5.5} strokeLinecap="round" />

        <g data-part="head">
          <g data-part="tufts">
            <path d="M468 120C456 98 448 74 444 48C466 60 492 76 512 96Z" fill={url('tuft')} />
            <path d="M632 120C644 98 652 74 656 48C634 60 608 76 588 96Z" fill={url('tuft')} />
            <path d="M452 64Q470 82 488 100M648 64Q630 82 612 100" fill="none" stroke="#a87449" strokeOpacity={0.55} strokeWidth={2} strokeLinecap="round" />
          </g>
          <g data-part="back">
            <path d={HEAD_SHAPE} fill={url('head')} />
            <path d={HEAD_SHAPE} fill="none" stroke={url('rim')} strokeWidth={2.5} />
            <path d="M474 222q8 6 16 0M610 222q8 6 16 0M500 236q8 5 16 0M584 236q8 5 16 0M536 242q7 4 14 0" fill="none" stroke="#a87449" strokeOpacity={0.55} strokeWidth={1.6} strokeLinecap="round" />
          </g>
          <g data-part="feathers">
            <path d={CAP} fill="#6b3d22" />
            {SPECKS.map(([x, y]) => (
              <ellipse key={`${x}-${y}`} cx={x} cy={y} rx={3.2} ry={2} fill="#efd7ad" opacity={0.5} />
            ))}
          </g>
          <g data-part="disc">
            <path d={DISC} fill={url('disc')} stroke="#6e4126" strokeOpacity={0.55} strokeWidth={3} />
            {RAYS.map((d, i) => (
              <path key={i} d={d} fill="none" stroke="#b88f62" strokeOpacity={0.35} strokeWidth={1.3} strokeLinecap="round" />
            ))}
            <ellipse cx={486} cy={200} rx={13} ry={7} fill="#f39a85" opacity={0.4} />
            <ellipse cx={614} cy={200} rx={13} ry={7} fill="#f39a85" opacity={0.4} />
          </g>
          {EYES.map((o, i) => (
            <g key={i} data-part={`eye-${i}`}>
              <circle cx={o.x} cy={o.y} r={33} fill="#2a180c" />
              <circle cx={o.x} cy={o.y} r={32.5} fill="none" stroke="#ffffff" strokeOpacity={0.12} />
              <g clipPath={url(`eye${i}`)}>
                <circle cx={o.x} cy={o.y} r={IRIS} fill={url('iris')} />
                <path d={FIBRES[i]} fill="none" stroke="#b4500d" strokeOpacity={0.3} strokeWidth={1.2} />
                <circle data-part={`pupil-${i}`} cx={o.x} cy={o.y} r={13} fill="#0b0503" />
                <circle cx={o.x} cy={o.y} r={IRIS} fill={url('irisshade')} />
                <g data-part={`glint-${i}`}>
                  <circle cx={o.x + 9} cy={o.y - 10} r={5.5} fill="#ffffff" opacity={0.95} />
                  <circle cx={o.x - 8} cy={o.y + 8} r={2.2} fill="#ffffff" opacity={0.7} />
                </g>
                <path data-part={`lid-${i}`} d={lidPath(o.x, o.y)} fill={url('lid')} stroke="#3b2313" strokeWidth={2.4} transform={`translate(0 ${-0.88 * LID_OPEN})`} />
              </g>
            </g>
          ))}
          <g data-part="beak">
            <ellipse cx={550} cy={216} rx={9} ry={3} fill="#5a3015" opacity={0.25} />
            <path d="M538 181Q550 173 562 181Q560 200 550 215Q540 200 538 181Z" fill={url('beak')} />
            <path d="M543 183Q545 195 548.5 204" fill="none" stroke="#ffffff" strokeOpacity={0.5} strokeWidth={2} strokeLinecap="round" />
          </g>
        </g>
        {LOOSE.map((v, i) => (
          <g key={i} data-part={`loose-${i}`} opacity={0} transform={`translate(${v.x} ${v.y})`}>
            <path d="M0 -10C5.5 -5 5.5 5 0 11C-5.5 5 -5.5 -5 0 -10Z" fill="#cfa274" />
            <path d="M0 -9V12" stroke="#8a5a36" strokeWidth={1} />
          </g>
        ))}
      </svg>

      <div aria-hidden="true" className="owl-vignette" />
      <button type="button" className="owl-hit" onClick={ruffle}>
        <span className="owl-sr">Tickle the owl</span>
      </button>
      {say && (
        <p className="owl-say" aria-live="polite">
          {say}
        </p>
      )}
    </div>
  );
}
