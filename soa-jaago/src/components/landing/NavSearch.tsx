// Navbar search: one small icon button that opens a minimal search panel.
//  • Searches pages, events, missions and Jaago Voices discussions (all words must match).
//  • Empty box → quick links: what's live now, the next upcoming drives and the main pages.
//  • Keyboard: Ctrl/⌘+K or "/" opens it, ↑/↓ moves, Enter opens, Esc closes.
// Combobox pattern (WAI-ARIA): the input owns a listbox and points at the active option.
import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, CalendarDays, CornerDownLeft, FileText, MapPin, MessageSquareText, Search, Target, X } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { MISSIONS } from '../../data/mockData';
import { DISCUSSIONS } from '../../data/communityData';
import './NavSearch.css';

type Kind = 'page' | 'event' | 'mission' | 'voice';

interface Item {
  id: string;
  kind: Kind;
  title: string;
  meta?: string;
  status?: string;
  href: string;
  /** lower-cased text the query is matched against */
  hay: string;
}

const PAGES: { title: string; href: string; meta: string }[] = [
  { title: 'Home', href: '/', meta: 'Live drives, impact map, honour wall' },
  { title: 'Events', href: '/events', meta: 'Live, upcoming and past drives' },
  { title: 'Jaago Voices', href: '/community', meta: 'Community discussions and polls' },
  { title: 'Our Story', href: '/about', meta: 'How SOA JAAGO started' },
  { title: 'Why JAAGO?', href: '/why-jaago', meta: 'Why students join' },
  { title: 'Hall of Fame', href: '/legends', meta: 'The JAAGO honour wall' },
  { title: 'Gallery', href: '/gallery', meta: 'Photos from our drives' },
  { title: 'Videos', href: '/videos', meta: 'Talks, drives and campaigns' },
  { title: 'Join / Member login', href: '/login', meta: 'Sign in with Google' },
];

const KIND_LABEL: Record<Kind, string> = { page: 'Pages', event: 'Events', mission: 'Missions', voice: 'Jaago Voices' };
const KIND_ICON: Record<Kind, ReactNode> = {
  page: <FileText size={15} />,
  event: <CalendarDays size={15} />,
  mission: <Target size={15} />,
  voice: <MessageSquareText size={15} />,
};
const MAX_RESULTS = 8;

export default function NavSearch() {
  const { events } = useApp();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const [active, setActive] = useState(0);
  const wrapRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const listId = useId();

  const all = useMemo<Item[]>(() => {
    const pages: Item[] = PAGES.map((p) => ({ id: `p-${p.href}`, kind: 'page', title: p.title, meta: p.meta, href: p.href, hay: `${p.title} ${p.meta}`.toLowerCase() }));
    const evs: Item[] = events.map((e) => ({
      id: `e-${e.id}`,
      kind: 'event',
      title: e.title,
      meta: `${e.date} · ${e.venue}`,
      status: e.status,
      href: `/events/${e.id}`,
      hay: `${e.title} ${e.venue} ${e.category} ${e.description} ${e.status}`.toLowerCase(),
    }));
    const mis: Item[] = MISSIONS.map((m) => ({
      id: `m-${m.id}`,
      kind: 'mission',
      title: m.title,
      meta: `${m.pillar} · ${m.location}`,
      href: `/events/${m.id}`,
      hay: `${m.title} ${m.pillar} ${m.location} ${m.description}`.toLowerCase(),
    }));
    const voices: Item[] = DISCUSSIONS.map((d) => ({
      id: `v-${d.id}`,
      kind: 'voice',
      title: d.title,
      meta: `${d.kind} · ${d.theme}`,
      href: `/community?post=${d.id}`,
      hay: `${d.title} ${d.excerpt} ${d.theme} ${d.kind} ${d.author}`.toLowerCase(),
    }));
    return [...pages, ...evs, ...mis, ...voices];
  }, [events]);

  const query = q.trim().toLowerCase();
  const results = useMemo<Item[]>(() => {
    if (!query) {
      // quick links: live now, the next two upcoming drives, then the main pages
      const live = all.filter((i) => i.kind === 'event' && i.status === 'LIVE');
      const upcoming = all.filter((i) => i.kind === 'event' && i.status === 'UPCOMING').slice(0, 2);
      const pages = all.filter((i) => i.kind === 'page' && ['/events', '/community', '/why-jaago'].includes(i.href));
      return [...live, ...upcoming, ...pages].slice(0, MAX_RESULTS);
    }
    const words = query.split(/\s+/);
    return all
      .filter((i) => words.every((w) => i.hay.includes(w)))
      .sort((a, b) => Number(b.title.toLowerCase().startsWith(words[0])) - Number(a.title.toLowerCase().startsWith(words[0])))
      .slice(0, MAX_RESULTS);
  }, [all, query]);

  // Ctrl/⌘+K or "/" opens search (not while typing in another field)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = e.target instanceof HTMLElement && (e.target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName));
      if ((e.key === 'k' && (e.metaKey || e.ctrlKey)) || (e.key === '/' && !typing)) {
        e.preventDefault();
        setOpen(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // focus the box when it opens; close on outside click
  useEffect(() => {
    if (!open) return;
    inputRef.current?.focus();
    const onDown = (e: PointerEvent) => {
      if (!wrapRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', onDown);
    return () => document.removeEventListener('pointerdown', onDown);
  }, [open]);

  const close = (refocus = true) => {
    setOpen(false);
    setQ('');
    if (refocus) triggerRef.current?.focus();
  };

  const go = (item: Item | undefined) => {
    if (!item) return;
    close(false);
    navigate(item.href);
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActive((a) => Math.min(results.length - 1, a + 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActive((a) => Math.max(0, a - 1));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      go(results[active]);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      close();
    }
  };

  // group the visible results under small headings, keeping one running index for ↑/↓
  let index = -1;
  const groups = (['event', 'mission', 'voice', 'page'] as Kind[])
    .map((kind) => ({ kind, items: results.filter((r) => r.kind === kind) }))
    .filter((g) => g.items.length);

  return (
    <div className="nsearch" ref={wrapRef}>
      <button
        ref={triggerRef}
        type="button"
        className="navbar-icon-btn"
        onClick={() => (open ? close() : setOpen(true))}
        aria-label="Search the site"
        aria-haspopup="listbox"
        aria-expanded={open}
        title="Search (Ctrl K)"
      >
        <Search size={17} />
      </button>

      {open && (
        <div className="nsearch__panel" role="dialog" aria-label="Search">
          <div className="nsearch__field">
            <Search size={16} aria-hidden="true" />
            <input
              ref={inputRef}
              type="search"
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
                setActive(0);
              }}
              onKeyDown={onKeyDown}
              placeholder="Search events, missions, discussions…"
              aria-label="Search events, missions, discussions and pages"
              role="combobox"
              aria-expanded="true"
              aria-controls={listId}
              aria-activedescendant={results[active] ? `${listId}-${results[active].id}` : undefined}
              aria-autocomplete="list"
              autoComplete="off"
              spellCheck={false}
            />
            {q ? (
              <button type="button" className="nsearch__clear" onClick={() => {
                  setQ('');
                  inputRef.current?.focus();
                }} aria-label="Clear search">
                <X size={14} />
              </button>
            ) : (
              <kbd className="nsearch__kbd">Esc</kbd>
            )}
          </div>

          <div className="nsearch__body">
            {!query && <p className="nsearch__hint">Quick links</p>}
            {results.length === 0 ? (
              <p className="nsearch__empty">
                No results for “{q.trim()}”. Try a place, a cause or an event name.
              </p>
            ) : (
              <ul id={listId} role="listbox" aria-label="Search results" className="nsearch__list">
                {groups.map((g) => (
                  <li key={g.kind} role="group" aria-label={KIND_LABEL[g.kind]}>
                    {query && <span className="nsearch__group">{KIND_LABEL[g.kind]}</span>}
                    <ul role="presentation">
                      {g.items.map((item) => {
                        index += 1;
                        const i = index;
                        return (
                          <li
                            key={item.id}
                            id={`${listId}-${item.id}`}
                            role="option"
                            aria-selected={i === active}
                            className={`nsearch__item${i === active ? ' is-active' : ''}`}
                            onPointerMove={() => setActive(i)}
                            onClick={() => go(item)}
                          >
                            <span className={`nsearch__icon is-${item.kind}`} aria-hidden="true">
                              {KIND_ICON[item.kind]}
                            </span>
                            <span className="nsearch__text">
                              <span className="nsearch__title">{item.title}</span>
                              {item.meta && (
                                <span className="nsearch__meta">
                                  {item.kind === 'event' && <MapPin size={11} aria-hidden="true" />}
                                  {item.meta}
                                </span>
                              )}
                            </span>
                            {item.status && <span className={`nsearch__status is-${item.status.toLowerCase()}`}>{item.status === 'LIVE' ? 'Live' : item.status === 'UPCOMING' ? 'Upcoming' : 'Past'}</span>}
                            <ArrowRight size={14} className="nsearch__go" aria-hidden="true" />
                          </li>
                        );
                      })}
                    </ul>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="nsearch__foot" aria-hidden="true">
            <span><kbd>↑</kbd><kbd>↓</kbd> move</span>
            <span><kbd><CornerDownLeft size={11} /></kbd> open</span>
            <span><kbd>Ctrl</kbd><kbd>K</kbd> search anywhere</span>
          </div>
        </div>
      )}
    </div>
  );
}
