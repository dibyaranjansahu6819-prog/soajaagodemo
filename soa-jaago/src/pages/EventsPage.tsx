import { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Calendar, MapPin, Clock, ChevronLeft, ChevronRight, ArrowUpDown, Users, CalendarCheck, ArrowRight, Images } from 'lucide-react';
import PublicNavbar from '../components/landing/PublicNavbar';
import SlideButton from '../components/ui/SlideButton';
import { EVENTS } from '../data/mockData';
import type { EventItem } from '../data/mockData';
import { EVENT_ARCHIVE } from '../data/eventArchive';
import './EventsPage.css';

// three.js is heavy — load the 3D logo separately so the page renders first
const JaagoLogo3D = lazy(() => import('../components/ui/JaagoLogo3D'));

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
/** Parses "18 Dec 2025" style dates (Date.parse is unreliable for these across browsers). */
const parts = (d: string) => {
  const m = d.match(/(\d{1,2})\s+([A-Za-z]{3})[a-z]*\s+(\d{4})/);
  return m ? { day: Number(m[1]), mon: Math.max(0, MONTHS.indexOf(m[2].toLowerCase())), year: Number(m[3]) } : null;
};
const toTime = (d: string) => {
  const p = parts(d);
  return p ? new Date(p.year, p.mon, p.day).getTime() : 0;
};
const yearOf = (d: string) => parts(d)?.year ?? new Date().getFullYear();

function DateTile({ date }: { date: string }) {
  const p = parts(date);
  if (!p) return null;
  return (
    <span className="ev4-datetile" aria-hidden="true">
      <b>{String(p.day).padStart(2, '0')}</b>
      <small>{MONTHS[p.mon].toUpperCase()}</small>
    </span>
  );
}

/** Horizontal, snap-scrolling row with arrow buttons. */
function Rail({ children, label }: { children: ReactNode; label: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const scroll = (d: number) => ref.current?.scrollBy({ left: d * ref.current.clientWidth * 0.8, behavior: 'smooth' });
  return (
    <div className="ev4-rail">
      <div className="ev4-rail__track" ref={ref} role="list" aria-label={label}>
        {children}
      </div>
      <div className="ev4-rail__nav">
        <button type="button" onClick={() => scroll(-1)} aria-label={`Scroll ${label} left`}>
          <ChevronLeft size={18} />
        </button>
        <button type="button" onClick={() => scroll(1)} aria-label={`Scroll ${label} right`}>
          <ChevronRight size={18} />
        </button>
      </div>
    </div>
  );
}

/** Live: poster + title only; details slide up on hover / focus (like Active Missions). */
function LiveCard({ e }: { e: EventItem }) {
  const navigate = useNavigate();
  const vol = e.volunteers;
  const pct = vol ? Math.min(100, Math.round((vol.current / vol.total) * 100)) : 0;
  return (
    <article className="ev4-live" role="listitem" tabIndex={0} aria-label={`${e.title} — live now`}>
      <img src={e.image} alt="" loading="lazy" />
      <span className="ev4-live__shade" aria-hidden="true" />
      <span className="ev4-badge">
        <i /> Live now
      </span>
      <div className="ev4-live__content">
        <span className="ev4-live__cat">{e.category}</span>
        <h3>{e.title}</h3>
        <div className="ev4-live__reveal">
          <ul className="ev4-facts">
            <li>
              <Clock size={14} /> {e.date} · {e.startTime}
              {e.endTime ? ` – ${e.endTime}` : ''}
            </li>
            <li>
              <MapPin size={14} /> {e.venue}
            </li>
          </ul>
          <p>{e.description}</p>
          {vol && (
            <div className="ev4-progress">
              <div>
                <span>
                  <Users size={13} /> {vol.current} / {vol.total} volunteers
                </span>
                <b>{pct}%</b>
              </div>
              <span className="ev4-bar">
                <span style={{ width: `${pct}%` }} />
              </span>
            </div>
          )}
          <SlideButton tone="light" icon={<ArrowRight size={18} />} onClick={() => navigate(`/events/${e.id}`)}>
            {e.actionLabel}
          </SlideButton>
        </div>
      </div>
    </article>
  );
}

function UpcomingCard({ e }: { e: EventItem }) {
  const navigate = useNavigate();
  const vol = e.volunteers;
  return (
    <article className="ev4-up" role="listitem">
      <Link to={`/events/${e.id}`} className="ev4-up__img" tabIndex={-1} aria-hidden="true">
        <img src={e.image} alt="" loading="lazy" />
        <DateTile date={e.date} />
      </Link>
      <div className="ev4-up__body">
        <span className="ev4-cat">{e.category}</span>
        <h3>
          <Link to={`/events/${e.id}`}>{e.title}</Link>
        </h3>
        <ul className="ev4-facts is-muted">
          <li>
            <Clock size={13} /> {e.startTime}
          </li>
          <li>
            <MapPin size={13} /> {e.venue}
          </li>
          {vol && (
            <li>
              <Users size={13} /> {vol.total - vol.current} spots left
            </li>
          )}
        </ul>
        <SlideButton icon={<ArrowRight size={18} />} onClick={() => navigate(`/events/${e.id}`)}>
          {e.actionLabel}
        </SlideButton>
      </div>
    </article>
  );
}

function PastCard({ e }: { e: EventItem }) {
  const to = e.actionRoute?.startsWith('/events/') ? e.actionRoute : '/gallery';
  return (
    <article className="ev4-past">
      <Link to={to} className="ev4-past__img" tabIndex={-1} aria-hidden="true">
        <img src={e.image} alt="" loading="lazy" />
        <span className="ev4-past__held">
          <CalendarCheck size={13} /> {e.date}
        </span>
      </Link>
      <div className="ev4-past__body">
        <span className="ev4-cat">{e.category}</span>
        <h3>
          <Link to={to}>{e.title}</Link>
        </h3>
        <p>{e.description}</p>
        <div className="ev4-past__foot">
          <span>
            <MapPin size={12} /> {e.venue}
          </span>
          {e.volunteers && (
            <span>
              <Users size={12} /> {e.volunteers.current}
            </span>
          )}
        </div>
        <Link to={to} className="ev4-past__link">
          <Images size={14} /> View photos
        </Link>
      </div>
    </article>
  );
}

export default function EventsPage() {
  const [params] = useSearchParams();
  const [year, setYear] = useState<'all' | number>('all');
  const [order, setOrder] = useState<'newest' | 'oldest'>('newest');

  const live = EVENTS.filter((e) => e.status === 'LIVE');
  const upcoming = [...EVENTS.filter((e) => e.status === 'UPCOMING')].sort((a, b) => toTime(a.date) - toTime(b.date));
  const pastAll = useMemo(() => [...EVENTS.filter((e) => e.status === 'COMPLETED'), ...EVENT_ARCHIVE], []);
  const years = useMemo(() => [...new Set(pastAll.map((e) => yearOf(e.date)))].sort((a, b) => b - a), [pastAll]);

  const pastByYear = useMemo(() => {
    const list = pastAll
      .filter((e) => year === 'all' || yearOf(e.date) === year)
      .sort((a, b) => (order === 'newest' ? toTime(b.date) - toTime(a.date) : toTime(a.date) - toTime(b.date)));
    const groups = new Map<number, EventItem[]>();
    list.forEach((e) => {
      const y = yearOf(e.date);
      if (!groups.has(y)) groups.set(y, []);
      groups.get(y)!.push(e);
    });
    return [...groups.entries()];
  }, [pastAll, year, order]);
  const pastCount = pastByYear.reduce((n, [, l]) => n + l.length, 0);

  // Deep links: /events?filter=live|upcoming|past
  useEffect(() => {
    const f = params.get('filter');
    const id = f === 'live' ? 'ev-live' : f === 'upcoming' ? 'ev-upcoming' : f === 'past' ? 'ev-previous' : null;
    if (!id) {
      window.scrollTo(0, 0);
      return;
    }
    const t = setTimeout(() => document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 120);
    return () => clearTimeout(t);
  }, [params]);

  return (
    <div className="events-page ev4">
      <PublicNavbar />

      <header className="ev4-hero">
        <div className="container ev4-hero__box">
          <img className="ev4-hero__bg" src="/images/events/events-header.webp" alt="" />
          <span className="ev4-hero__beam" aria-hidden="true" />
          <div className="ev4-hero__logo" aria-hidden="true">
            <Suspense fallback={null}>
              <JaagoLogo3D />
            </Suspense>
          </div>
          <div className="ev4-hero__text">
          <span className="ev4-eyebrow">SOA JAAGO · Events</span>
          <h1>Events</h1>
          <p className="ev4-hero__lede">Drives, camps and celebrations — join one live, register for what's next, or relive the ones we've held.</p>
          <nav className="ev4-jump" aria-label="Jump to section">
            <a href="#ev-live" className="is-live">
              <i aria-hidden="true" /> Live : <b>{live.length}</b>
            </a>
            <a href="#ev-upcoming">
              Upcoming : <b>{upcoming.length}</b>
            </a>
            <a href="#ev-previous">
              Previous : <b>{pastAll.length}</b>
            </a>
          </nav>
          </div>
        </div>
      </header>

      <main className="container ev4-main">
        <section id="ev-live" className="ev4-section">
          <header className="ev4-head">
            <h2>Live events</h2>
            <p>Hover a poster for the details.</p>
          </header>
          {live.length ? (
            <Rail label="Live events">
              {live.map((e) => (
                <LiveCard key={e.id} e={e} />
              ))}
            </Rail>
          ) : (
            <p className="ev4-empty">Nothing is live right now — see what's coming up below.</p>
          )}
        </section>

        <section id="ev-upcoming" className="ev4-section">
          <header className="ev4-head">
            <h2>Upcoming events</h2>
            <p>Register early — volunteer spots fill fast.</p>
          </header>
          {upcoming.length ? (
            <Rail label="Upcoming events">
              {upcoming.map((e) => (
                <UpcomingCard key={e.id} e={e} />
              ))}
            </Rail>
          ) : (
            <p className="ev4-empty">No upcoming events announced yet.</p>
          )}
        </section>

        <section id="ev-previous" className="ev4-section">
          <header className="ev4-head ev4-head--tools">
            <div>
              <h2>Previous events</h2>
              <p>
                {pastCount} events {year === 'all' ? 'across all years' : `in ${year}`}
              </p>
            </div>
            <div className="ev4-tools">
              <div className="ev4-seg" role="tablist" aria-label="Filter by year">
                <button type="button" role="tab" aria-selected={year === 'all'} className={year === 'all' ? 'is-on' : ''} onClick={() => setYear('all')}>
                  All years
                </button>
                {years.map((y) => (
                  <button key={y} type="button" role="tab" aria-selected={year === y} className={year === y ? 'is-on' : ''} onClick={() => setYear(y)}>
                    {y}
                  </button>
                ))}
              </div>
              <button type="button" className="ev4-sort" onClick={() => setOrder((o) => (o === 'newest' ? 'oldest' : 'newest'))}>
                <ArrowUpDown size={14} /> {order === 'newest' ? 'Newest first' : 'Oldest first'}
              </button>
            </div>
          </header>

          {pastByYear.length ? (
            <div className="ev4-years" key={`${year}-${order}`}>
              {pastByYear.map(([y, list]) => (
                <div key={y} className="ev4-year">
                  <h3 className="ev4-year__label">
                    <Calendar size={16} /> {y}
                    <small>
                      {list.length} event{list.length === 1 ? '' : 's'}
                    </small>
                  </h3>
                  <div className="ev4-past-grid">
                    {list.map((e) => (
                      <PastCard key={e.id} e={e} />
                    ))}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="ev4-empty">No events recorded for {year}.</p>
          )}
        </section>
      </main>
    </div>
  );
}
