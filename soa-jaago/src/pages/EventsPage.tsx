'use client';
import { Suspense, lazy, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import type { CSSProperties, PointerEvent as ReactPointerEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  Calendar, MapPin, Clock, ArrowUpDown, Users, CalendarCheck, ArrowRight, Images, Search, X, CalendarPlus, Radio,
  Sparkles, ArrowDown, LayoutGrid, CalendarClock, History, SlidersHorizontal, ChevronDown,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import PublicNavbar from '../components/landing/PublicNavbar';
import SlideButton from '../components/ui/SlideButton';
import { applyTilt, resetTilt } from '../lib/tilt';
import { useEvents } from '../lib/publicData';
import type { EventItem } from '../data/mockData';
import GoldButton from '../components/ui/GoldButton';
import './EventsPage.css';

// three.js is heavy — load the 3D logo separately so the page renders first
const JaagoLogo3D = lazy(() => import('../components/ui/JaagoLogo3D'));

/* ───────────── date helpers ───────────── */
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
/** Parses "18 Dec 2025" style dates (Date.parse is unreliable for these across browsers). */
const parts = (d: string) => {
  const m = d.match(/(\d{1,2})\s+([A-Za-z]{3})[a-z]*\s+(\d{4})/);
  return m ? { day: Number(m[1]), mon: Math.max(0, MONTHS.indexOf(m[2].toLowerCase())), year: Number(m[3]) } : null;
};
const clock = (t?: string) => {
  const m = t?.match(/(\d{1,2}):(\d{2})\s*(AM|PM)/i);
  if (!m) return { h: 9, min: 0 };
  let h = Number(m[1]) % 12;
  if (m[3].toUpperCase() === 'PM') h += 12;
  return { h, min: Number(m[2]) };
};
const startOf = (e: EventItem) => {
  const p = parts(e.date);
  if (!p) return 0;
  const c = clock(e.startTime);
  return new Date(p.year, p.mon, p.day, c.h, c.min).getTime();
};
const toTime = (d: string) => {
  const p = parts(d);
  return p ? new Date(p.year, p.mon, p.day).getTime() : 0;
};
const yearOf = (d: string) => parts(d)?.year ?? new Date().getFullYear();

/** Downloads a calendar file for the event (works with Google, Outlook and Apple Calendar). */
function addToCalendar(e: EventItem) {
  const start = new Date(startOf(e));
  const end = new Date(start.getTime() + 3 * 3600_000);
  const fmt = (d: Date) => d.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  const esc = (s: string) => s.replace(/[,;\\]/g, (c) => `\\${c}`).replace(/\n/g, '\\n');
  const ics = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//SOA JAAGO//Events//EN',
    'BEGIN:VEVENT',
    `UID:${e.id}@soajaago`,
    `DTSTAMP:${fmt(new Date())}`,
    `DTSTART:${fmt(start)}`,
    `DTEND:${fmt(end)}`,
    `SUMMARY:${esc(`JAAGO · ${e.title}`)}`,
    `LOCATION:${esc(e.venue)}`,
    `DESCRIPTION:${esc(e.description)}`,
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n');
  const url = URL.createObjectURL(new Blob([ics], { type: 'text/calendar' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = `${e.title.replace(/[^\w]+/g, '-').toLowerCase()}.ics`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/* ───────────── small hooks ───────────── */
/** The current time, ticking every second. `null` until the page is running in the browser: the
 *  page is pre-rendered to HTML at build time, so clock-based text (countdowns, "in 3 days") is
 *  filled in after hydration instead of showing the build machine's time. */
let clockNow = 0;
const clockListeners = new Set<() => void>();
let clockTimer = 0;
function subscribeClock(cb: () => void) {
  clockListeners.add(cb);
  if (!clockTimer) {
    clockNow = Date.now();
    clockTimer = window.setInterval(() => {
      clockNow = Date.now();
      clockListeners.forEach((l) => l());
    }, 1000);
  }
  return () => {
    clockListeners.delete(cb);
    if (!clockListeners.size) {
      window.clearInterval(clockTimer);
      clockTimer = 0;
    }
  };
}
function useNow(): number | null {
  return useSyncExternalStore(
    subscribeClock,
    () => clockNow || (clockNow = Date.now()),
    () => null,
  );
}

/** Counts up from 0 once the element is on screen. */
function CountUp({ to }: { to: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [n, setN] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(([en]) => {
      if (!en.isIntersecting) return;
      io.disconnect();
      const t0 = performance.now();
      const step = (t: number) => {
        const k = Math.min(1, (t - t0) / 900);
        setN(Math.round(to * (1 - Math.pow(1 - k, 3))));
        if (k < 1) requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    });
    io.observe(el);
    return () => io.disconnect();
  }, [to]);
  return <span ref={ref}>{n}</span>;
}

/** Adds .is-in to every .ev5-reveal under root as it scrolls into view. */
function useReveal(dep: unknown) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const root = ref.current;
    if (!root) return;
    const io = new IntersectionObserver(
      (entries) =>
        entries.forEach((en) => {
          if (en.isIntersecting) {
            en.target.classList.add('is-in');
            io.unobserve(en.target);
          }
        }),
      { rootMargin: '0px 0px -8% 0px' }
    );
    const watch = () => root.querySelectorAll('.ev5-reveal:not(.is-in)').forEach((el) => io.observe(el));
    watch();
    // events arrive from the API after the first render: observe cards that appear later too (otherwise they
    // stayed invisible), re-scanning at most once per frame
    let queued = 0;
    const mo = new MutationObserver(() => {
      if (!queued) queued = requestAnimationFrame(() => { queued = 0; watch(); });
    });
    mo.observe(root, { childList: true, subtree: true });
    return () => {
      io.disconnect();
      mo.disconnect();
      cancelAnimationFrame(queued);
    };
  }, [dep]);
  return ref;
}

/** Pointer position → CSS vars, for the spotlight glow that follows the cursor on cards. */
const glow = (e: ReactPointerEvent<HTMLElement>) => {
  const r = e.currentTarget.getBoundingClientRect();
  e.currentTarget.style.setProperty('--mx', `${e.clientX - r.left}px`);
  e.currentTarget.style.setProperty('--my', `${e.clientY - r.top}px`);
};

function Countdown({ target, now }: { target: number; now: number | null }) {
  const d = now === null ? 0 : Math.max(0, target - now);
  const units = [
    { v: Math.floor(d / 86400000), l: 'days' },
    { v: Math.floor((d / 3600000) % 24), l: 'hrs' },
    { v: Math.floor((d / 60000) % 60), l: 'min' },
    { v: Math.floor((d / 1000) % 60), l: 'sec' },
  ];
  return (
    <div className="ev5-count" aria-label="Time until it starts">
      {units.map((u) => (
        <span key={u.l}>
          <b>{now === null ? '--' : String(u.v).padStart(2, '0')}</b>
          <small>{u.l}</small>
        </span>
      ))}
    </div>
  );
}

/* ───────────── cards ───────────── */
function LiveCard({ e, i }: { e: EventItem; i: number }) {
  const navigate = useNavigate();
  const vol = e.volunteers;
  const pct = vol ? Math.min(100, Math.round((vol.current / vol.total) * 100)) : 0;
  return (
    <article className="ev5-live ev5-reveal" style={{ '--d': `${i * 90}ms` } as CSSProperties} tabIndex={0} onPointerMove={glow} aria-label={`${e.title} — live now`}>
      <div className="ev5-live__media">
        <img src={e.image} alt="" loading="lazy" />
      </div>
      <span className="ev5-live__shade" aria-hidden="true" />
      <span className="ev5-live__glow" aria-hidden="true" />
      <span className="ev5-badge">
        <i /> Live now
      </span>
      <div className="ev5-live__content">
        <span className="ev5-cat is-light">{e.category}</span>
        <h3>{e.title}</h3>
        <ul className="ev5-facts is-light">
          <li>
            <Clock size={14} /> Started {e.startTime}
            {e.endTime ? ` · till ${e.endTime}` : ''}
          </li>
          <li>
            <MapPin size={14} /> {e.venue}
          </li>
        </ul>
        {vol && (
          <div className="ev5-meter is-light">
            <div>
              <span>
                <Users size={13} /> {vol.current}/{vol.total} volunteers
              </span>
              <b>{pct}%</b>
            </div>
            <span className="ev5-meter__bar">
              <span style={{ width: `${pct}%` }} />
            </span>
          </div>
        )}
        <div className="ev5-live__more">
          <p>{e.description}</p>
          <SlideButton tone="light" icon={<ArrowRight size={18} />} onClick={() => navigate(`/events/${e.id}`)}>
            {e.actionLabel}
          </SlideButton>
        </div>
      </div>
    </article>
  );
}

function UpcomingRow({ e, i, now }: { e: EventItem; i: number; now: number | null }) {
  const navigate = useNavigate();
  const p = parts(e.date);
  const t = startOf(e);
  // calendar days until the event (Sunday from Wednesday = 4), not rounded-up hours
  const midnight = (ms: number) => new Date(ms).setHours(0, 0, 0, 0);
  const days = now !== null && t > now ? Math.round((midnight(t) - midnight(now)) / 86400000) : 0;
  const vol = e.volunteers;
  const left = vol ? vol.total - vol.current : null;
  const pct = vol ? Math.round((vol.current / vol.total) * 100) : 0;
  return (
    <li className="ev5-tl__item ev5-reveal" style={{ '--d': `${i * 80}ms` } as CSSProperties}>
      <div className="ev5-tl__date" aria-hidden="true">
        {p && (
          <>
            <b>{String(p.day).padStart(2, '0')}</b>
            <span>{MONTHS[p.mon].toUpperCase()}</span>
            <small>{WEEKDAYS[new Date(p.year, p.mon, p.day).getDay()]}</small>
          </>
        )}
      </div>
      <span className="ev5-tl__dot" aria-hidden="true" />
      <article className="ev5-up" onPointerMove={glow}>
        <Link to={`/events/${e.id}`} className="ev5-up__img" tabIndex={-1} aria-hidden="true">
          <img src={e.image} alt="" loading="lazy" />
        </Link>
        <div className="ev5-up__body">
          <div className="ev5-up__top">
            <span className="ev5-cat">{e.category}</span>
            {days > 0 ? <span className="ev5-chip is-soon">{days === 1 ? 'tomorrow' : `in ${days} days`}</span> : <span className="ev5-chip">Registration open</span>}
          </div>
          <h3>
            <Link to={`/events/${e.id}`}>{e.title}</Link>
          </h3>
          <ul className="ev5-facts">
            <li>
              <Calendar size={13} /> {e.date}
            </li>
            <li>
              <Clock size={13} /> {e.startTime}
            </li>
            <li>
              <MapPin size={13} /> {e.venue}
            </li>
          </ul>
          {vol && (
            <div className="ev5-meter">
              <div>
                <span>
                  <Users size={13} /> {left} spots left
                </span>
                <b>{pct}% filled</b>
              </div>
              <span className="ev5-meter__bar">
                <span style={{ width: `${pct}%` }} />
              </span>
            </div>
          )}
          <div className="ev5-up__actions">
            <SlideButton tone="royal" icon={<ArrowRight size={18} />} onClick={() => navigate(`/events/${e.id}`)}>
              {e.actionLabel}
            </SlideButton>
            <button type="button" className="ev5-ghost" onClick={() => addToCalendar(e)}>
              <CalendarPlus size={16} /> Add to calendar
            </button>
          </div>
        </div>
      </article>
    </li>
  );
}

function PastCard({ e, i }: { e: EventItem; i: number }) {
  const to = e.actionRoute?.startsWith('/events/') ? e.actionRoute : '/gallery';
  return (
    <article
      className="ev5-past ev5-reveal"
      style={{ '--d': `${(i % 4) * 70}ms` } as CSSProperties}
      onPointerMove={(ev) => ev.pointerType !== 'touch' && applyTilt(ev.currentTarget, ev.clientX, ev.clientY, 6)}
      onPointerLeave={(ev) => resetTilt(ev.currentTarget)}
    >
      <Link to={to} className="ev5-past__link" aria-label={`${e.title} — view photos`}>
        <img src={e.image} alt="" loading="lazy" />
        <span className="ev5-past__shade" aria-hidden="true" />
        <span className="ev5-past__date">
          <CalendarCheck size={13} /> {e.date}
        </span>
        <div className="ev5-past__body">
          <span className="ev5-cat is-light">{e.category}</span>
          <h3>{e.title}</h3>
          <p>{e.description}</p>
          <div className="ev5-past__foot">
            <span>
              <MapPin size={12} /> {e.venue}
            </span>
            {e.volunteers && (
              <span>
                <Users size={12} /> {e.volunteers.current}
              </span>
            )}
            <span className="ev5-past__cta">
              <Images size={14} /> Photos
            </span>
          </div>
        </div>
      </Link>
    </article>
  );
}

/* ───────────── page ───────────── */
type View = 'all' | 'live' | 'upcoming' | 'past';

export default function EventsPage() {
  const { data: EVENTS } = useEvents();
  const [params] = useSearchParams();
  const initial = params.get('filter');
  const [view, setView] = useState<View>(initial === 'live' || initial === 'upcoming' || initial === 'past' ? initial : 'all');
  // ?filter= can arrive after the first render (statically rendered page): apply it once it does
  useEffect(() => {
    if (initial === 'live' || initial === 'upcoming' || initial === 'past') setView(initial);
  }, [initial]);
  const [cat, setCat] = useState('All');
  const [q, setQ] = useState('');
  const [year, setYear] = useState<'all' | number>('all');
  const [order, setOrder] = useState<'newest' | 'oldest'>('newest');
  const now = useNow();
  const heroRef = useRef<HTMLElement>(null);
  const toolbarRef = useRef<HTMLDivElement>(null);
  const [barHidden, setBarHidden] = useState(false);

  // The view bar tucks away while you scroll down through events and slides back on the way up
  useEffect(() => {
    let last = window.scrollY;
    const onScroll = () => {
      const y = window.scrollY;
      const stuck = (toolbarRef.current?.getBoundingClientRect().top ?? 999) <= 84; // docked under the floating navbar
      if (!stuck || y < last - 4) setBarHidden(false);
      else if (y > last + 4) setBarHidden(true);
      last = y;
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const pastAll = useMemo(() => EVENTS.filter((e) => e.status === 'COMPLETED'), [EVENTS]);
  const liveAll = EVENTS.filter((e) => e.status === 'LIVE');
  const upAll = useMemo(() => [...EVENTS.filter((e) => e.status === 'UPCOMING')].sort((a, b) => startOf(a) - startOf(b)), [EVENTS]);
  const categories = useMemo(() => ['All', ...new Set(EVENTS.map((e) => e.category))], [EVENTS]);

  const match = (e: EventItem) => {
    const s = q.trim().toLowerCase();
    return (cat === 'All' || e.category === cat) && (!s || `${e.title} ${e.venue} ${e.category}`.toLowerCase().includes(s));
  };
  const live = liveAll.filter(match);
  const upcoming = upAll.filter(match);
  const years = useMemo(() => [...new Set(pastAll.map((e) => yearOf(e.date)))].sort((a, b) => b - a), [pastAll]);
  const pastByYear = useMemo(() => {
    const list = pastAll
      .filter(match)
      .filter((e) => year === 'all' || yearOf(e.date) === year)
      .sort((a, b) => (order === 'newest' ? toTime(b.date) - toTime(a.date) : toTime(a.date) - toTime(b.date)));
    const groups = new Map<number, EventItem[]>();
    list.forEach((e) => {
      const y = yearOf(e.date);
      if (!groups.has(y)) groups.set(y, []);
      groups.get(y)!.push(e);
    });
    return [...groups.entries()];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pastAll, year, order, cat, q]);
  const pastCount = pastByYear.reduce((n, [, l]) => n + l.length, 0);

  // before the clock is known (pre-rendered HTML) the first upcoming event is "next"
  const next = upAll.find((e) => now === null || startOf(e) > now) ?? upAll[0];
  const nextIsFuture = next ? now === null || startOf(next) > now : false;

  const show = (v: View) => view === 'all' || view === v;
  const filtering = cat !== 'All' || q.trim() !== '';
  const nothing = (show('live') ? live.length : 0) + (show('upcoming') ? upcoming.length : 0) + (show('past') ? pastCount : 0) === 0;

  const mainRef = useReveal(`${view}|${cat}|${q}|${year}|${order}`);

  // Deep links: /events?filter=live|upcoming|past
  useEffect(() => {
    if (!initial) window.scrollTo(0, 0);
    else setTimeout(() => document.getElementById('ev5-board')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 150);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const goto = (v: View) => {
    setView(v);
    document.getElementById('ev5-board')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  // Hero parallax: glows, grid and the 3D stage drift a little with the pointer
  const onHeroMove = (e: ReactPointerEvent<HTMLElement>) => {
    if (e.pointerType === 'touch') return;
    const r = e.currentTarget.getBoundingClientRect();
    e.currentTarget.style.setProperty('--px', String(((e.clientX - r.left) / r.width - 0.5) * 2));
    e.currentTarget.style.setProperty('--py', String(((e.clientY - r.top) / r.height - 0.5) * 2));
  };

  const VIEWS: { key: View; label: string; n: number; icon: LucideIcon }[] = [
    { key: 'all', label: 'All', n: live.length + upcoming.length + pastCount, icon: LayoutGrid },
    { key: 'live', label: 'Live', n: live.length, icon: Radio },
    { key: 'upcoming', label: 'Upcoming', n: upcoming.length, icon: CalendarClock },
    { key: 'past', label: 'Previous', n: pastCount, icon: History },
  ];

  return (
    <div className="ev5">
      <PublicNavbar />

      {/* ═══ Hero ═══ */}
      <header className="ev5-hero" ref={heroRef} onPointerMove={onHeroMove}>
        {/* Team JAAGO on stage — the spotlight in the photo falls on the 3D logo */}
        <img className="ev5-hero__photo" src="/images/events/events-hero-bg.webp" alt="" />
        <span className="ev5-hero__shade" aria-hidden="true" />

        <div className="container ev5-hero__inner">
          <div className="ev5-hero__copy">
            {liveAll.length > 0 && (
              <button type="button" className="ev5-livepill" onClick={() => goto('live')}>
                <i /> {liveAll.length} event{liveAll.length === 1 ? '' : 's'} live right now <ArrowRight size={14} />
              </button>
            )}
            <h1>
              Show up. Serve.
              <br />
              <span>Celebrate together.</span>
            </h1>
            <p>Teaching drives, health camps, plantations and festivals run by SOA JAAGO volunteers — join one today, plan for the next, or relive the ones we've held.</p>

            <div className="ev5-stats">
              <button type="button" onClick={() => goto('live')}>
                <b>
                  <CountUp to={liveAll.length} />
                </b>
                <span>
                  <Radio size={13} /> Live now
                </span>
              </button>
              <button type="button" onClick={() => goto('upcoming')}>
                <b>
                  <CountUp to={upAll.length} />
                </b>
                <span>
                  <Calendar size={13} /> Upcoming
                </span>
              </button>
              <button type="button" onClick={() => goto('past')}>
                <b>
                  <CountUp to={pastAll.length} />
                </b>
                <span>
                  <CalendarCheck size={13} /> Held so far
                </span>
              </button>
            </div>
          </div>

          <div className="ev5-stage">
            <div className="ev5-stage__ring" aria-hidden="true" />
            <div className="ev5-stage__floor" aria-hidden="true" />
            <div className="ev5-stage__logo" aria-hidden="true">
              <Suspense fallback={<img className="ev5-stage__fallback" src="/images/jaago-logo.png" alt="" />}>
                <JaagoLogo3D />
              </Suspense>
            </div>

            {next && (
              <Link to={`/events/${next.id}`} className="ev5-next">
                <span className="ev5-next__label">
                  <Sparkles size={13} /> Next up
                </span>
                <strong>{next.title}</strong>
                <small>
                  <Calendar size={12} /> {next.date} · {next.startTime}
                </small>
                {nextIsFuture ? <Countdown target={startOf(next)} now={now} /> : <small className="ev5-next__venue"><MapPin size={12} /> {next.venue}</small>}
              </Link>
            )}
          </div>
        </div>

        <button type="button" className="ev5-hero__cue" onClick={() => goto('all')} aria-label="Browse all events">
          <ArrowDown size={18} />
        </button>
      </header>

      {/* ═══ Toolbar: view bar (left) · theme (middle) · search (right) ═══ */}
      <div className={`ev5-toolbar${barHidden ? ' is-hidden' : ''}`} id="ev5-board" ref={toolbarRef}>
        <div className="container ev5-toolbar__inner">
          <div className="ev5-bar" role="tablist" aria-label="Show events">
            {VIEWS.map((v) => (
              <button key={v.key} type="button" role="tab" aria-selected={view === v.key} className={`ev5-bar__btn${view === v.key ? ' is-on' : ''}`} onClick={() => setView(v.key)}>
                <v.icon size={17} strokeWidth={2.3} className="ev5-bar__icon" />
                <span>{v.label}</span>
                <small>{v.n}</small>
              </button>
            ))}
          </div>

          <label className={`ev5-theme${cat !== 'All' ? ' is-set' : ''}`}>
            <SlidersHorizontal size={16} />
            <select value={cat} onChange={(e) => setCat(e.target.value)} aria-label="Filter by theme">
              {categories.map((c) => (
                <option key={c} value={c}>
                  {c === 'All' ? 'All themes' : c}
                </option>
              ))}
            </select>
            <ChevronDown size={16} className="ev5-theme__chev" />
          </label>

          <div className="ev5-searchbox">
            {/* Uiverse (jubayer-10): a blue circle that opens into a search bar */}
            <label className={`ev5-orb${q ? ' is-filled' : ''}`}>
              <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
                <path d="M18.9,16.776A10.539,10.539,0,1,0,16.776,18.9l5.1,5.1L24,21.88ZM10.5,18A7.5,7.5,0,1,1,18,10.5,7.507,7.507,0,0,1,10.5,18Z" />
              </svg>
              <input type="text" placeholder="Search events…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search events or places" />
            </label>
            {filtering && (
              <button
                type="button"
                className="ev5-clear"
                onClick={() => {
                  setCat('All');
                  setQ('');
                }}
                aria-label="Clear filters"
                title="Clear filters"
              >
                <X size={14} />
              </button>
            )}
          </div>
        </div>
      </div>

      <main className="container ev5-main" ref={mainRef}>
        {nothing && (
          <div className="ev5-empty">
            <Search size={22} />
            <p>No events match that. Try another cause or clear the search.</p>
          </div>
        )}

        {show('live') && live.length > 0 && (
          <section className="ev5-section" id="ev-live">
            <header className="ev5-head ev5-reveal">
              <span className="ev5-kicker is-live">
                <i /> Happening now
              </span>
              <h2>Live events</h2>
            </header>
            <div className={`ev5-live-grid${live.length === 1 ? ' is-single' : ''}`}>
              {live.map((e, i) => (
                <LiveCard key={e.id} e={e} i={i} />
              ))}
            </div>
          </section>
        )}

        {show('upcoming') && upcoming.length > 0 && (
          <section className="ev5-section" id="ev-upcoming">
            <header className="ev5-head ev5-reveal">
              <span className="ev5-kicker">Plan ahead</span>
              <h2>Upcoming events</h2>
              <p>Register early — volunteer spots fill fast. Add any event to your calendar in one tap.</p>
            </header>
            <ol className="ev5-tl">
              {upcoming.map((e, i) => (
                <UpcomingRow key={e.id} e={e} i={i} now={now} />
              ))}
            </ol>
          </section>
        )}

        {show('past') && (
          <section className="ev5-section" id="ev-previous">
            <header className="ev5-head ev5-head--tools ev5-reveal">
              <div>
                <span className="ev5-kicker">The archive</span>
                <h2>Previous events</h2>
                <p>
                  {pastCount} event{pastCount === 1 ? '' : 's'} {year === 'all' ? 'across all years' : `in ${year}`}
                </p>
              </div>
              <div className="ev5-tools">
                <div className="ev5-seg" role="tablist" aria-label="Filter by year">
                  <button type="button" role="tab" aria-selected={year === 'all'} className={year === 'all' ? 'is-on' : ''} onClick={() => setYear('all')}>
                    All years
                  </button>
                  {years.map((y) => (
                    <button key={y} type="button" role="tab" aria-selected={year === y} className={year === y ? 'is-on' : ''} onClick={() => setYear(y)}>
                      {y}
                    </button>
                  ))}
                </div>
                <button type="button" className="ev5-ghost" onClick={() => setOrder((o) => (o === 'newest' ? 'oldest' : 'newest'))}>
                  <ArrowUpDown size={14} /> {order === 'newest' ? 'Newest first' : 'Oldest first'}
                </button>
              </div>
            </header>

            {pastCount > 0 && (
              <div className="ev5-past-grid">
                {/* one continuous grid; each year opens with its own marker tile */}
                {pastByYear.map(([y, list]) => [
                  <button
                    key={`y-${y}`}
                    type="button"
                    className={`ev5-yeartile ev5-reveal${year === y ? ' is-on' : ''}`}
                    onClick={() => setYear(year === y ? 'all' : y)}
                    aria-label={year === y ? 'Show all years' : `Show only ${y}`}
                  >
                    <span>{y}</span>
                    <small>
                      {list.length} event{list.length === 1 ? '' : 's'}
                    </small>
                    <em>{year === y ? 'Show all years' : 'Show only this year'}</em>
                  </button>,
                  ...list.map((e, i) => <PastCard key={e.id} e={e} i={i + 1} />),
                ])}
              </div>
            )}
            {pastCount === 0 && !nothing && <p className="ev5-empty">No previous events match these filters.</p>}
          </section>
        )}

        {/* Closing band */}
        <section className="ev5-cta ev5-reveal">
          <img className="ev5-cta__photo" src="/images/footer/footer-bg.webp" alt="" loading="lazy" />
          <div className="ev5-cta__copy">
            <h2>Never miss the next one.</h2>
            <p>Members get reminders before events they register for, and their hours are verified by QR at the venue.</p>
          </div>
          {/* the same gold "Join JAAGO now" button as the landing page footer */}
          <GoldButton to="/login" className="gold-btn--join" icon={<ArrowRight size={17} />}>Join JAAGO now</GoldButton>
        </section>
      </main>
    </div>
  );
}
