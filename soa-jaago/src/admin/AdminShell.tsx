// SOA JAAGO — refined admin portal shell (main admin + local admins).
// Grouped sidebar, sticky top bar with page title, quick-jump search and notifications.
import { useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import { Bell, ExternalLink, LogOut, Menu, Search, X, ShieldCheck } from 'lucide-react';
import './AdminShell.css';

export interface NavItem {
  key: string;
  label: string;
  icon: LucideIcon;
  badge?: number | string;
  /** red = needs attention, green = live/on */
  tone?: 'red' | 'green';
  hint?: string;
}
export interface NavGroup {
  label: string;
  items: NavItem[];
}
export interface AdminNotice {
  id: string;
  title: string;
  body: string;
  when: string;
  go?: string;
}

const SITE_URL = import.meta.env.DEV ? 'http://localhost:5173/' : 'https://soajaago.com/';

export default function AdminShell({
  groups,
  active,
  onNav,
  roleLabel,
  roleTone = 'main',
  user,
  notices = [],
  onLogout,
  children,
}: {
  groups: NavGroup[];
  active: string;
  onNav: (key: string) => void;
  roleLabel: string;
  roleTone?: 'main' | 'attendance' | 'events';
  user: { name: string; email: string };
  notices?: AdminNotice[];
  onLogout: () => void;
  children: ReactNode;
}) {
  const [drawer, setDrawer] = useState(false);
  const [bell, setBell] = useState(false);
  const [q, setQ] = useState('');
  const [seen, setSeen] = useState(false);
  const bellRef = useRef<HTMLDivElement>(null);

  const all = groups.flatMap((g) => g.items);
  const current = all.find((i) => i.key === active) ?? all[0];
  const group = groups.find((g) => g.items.some((i) => i.key === active));
  const results = useMemo(() => {
    const s = q.trim().toLowerCase();
    return s ? all.filter((i) => `${i.label} ${i.hint ?? ''}`.toLowerCase().includes(s)).slice(0, 6) : [];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q]);

  useEffect(() => {
    if (!bell) return;
    const close = (e: MouseEvent) => {
      if (!bellRef.current?.contains(e.target as Node)) setBell(false);
    };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [bell]);

  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [active]);

  const go = (key: string) => {
    onNav(key);
    setDrawer(false);
    setQ('');
    setBell(false);
  };
  const initials = user.name
    .split(' ')
    .map((w) => w[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
  const today = new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });

  return (
    <div className={`as as--${roleTone}`}>
      <aside className={`as-side${drawer ? ' is-open' : ''}`}>
        <div className="as-brand">
          <img src="/images/jaago-logo.png" alt="" />
          <div>
            <strong>SOA JAAGO</strong>
            <span className="as-role">
              <ShieldCheck size={12} /> {roleLabel}
            </span>
          </div>
          <button className="as-side__close" onClick={() => setDrawer(false)} aria-label="Close menu">
            <X size={18} />
          </button>
        </div>

        <nav className="as-nav" aria-label="Admin sections">
          {groups.map((g) => (
            <div key={g.label} className="as-nav__group">
              <span className="as-nav__label">{g.label}</span>
              {g.items.map((it) => (
                <button key={it.key} className={`as-nav__item${active === it.key ? ' is-on' : ''}`} onClick={() => go(it.key)} aria-current={active === it.key ? 'page' : undefined}>
                  <it.icon size={18} />
                  <span>{it.label}</span>
                  {it.badge != null && it.badge !== 0 && <em className={`as-badge${it.tone ? ` is-${it.tone}` : ''}`}>{it.badge}</em>}
                </button>
              ))}
            </div>
          ))}
        </nav>

        <div className="as-me">
          <span className="as-me__avatar">{initials}</span>
          <div>
            <strong>{user.name}</strong>
            <small>{user.email}</small>
          </div>
          <button onClick={onLogout} aria-label="Sign out" title="Sign out">
            <LogOut size={17} />
          </button>
        </div>
      </aside>
      {drawer && <div className="as-scrim" onClick={() => setDrawer(false)} />}

      <div className="as-main">
        <header className="as-top">
          <button className="as-burger" onClick={() => setDrawer(true)} aria-label="Open menu">
            <Menu size={20} />
          </button>
          <div className="as-title">
            <small>
              {group?.label ?? 'Admin'} · {today}
            </small>
            <h1>{current?.label}</h1>
          </div>

          <div className="as-search">
            <Search size={16} />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Jump to…" aria-label="Jump to a section" />
            {results.length > 0 && (
              <ul className="as-search__results">
                {results.map((r) => (
                  <li key={r.key}>
                    <button onClick={() => go(r.key)}>
                      <r.icon size={15} /> {r.label}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="as-bell" ref={bellRef}>
            <button
              className="as-iconbtn"
              onClick={() => {
                setBell((b) => !b);
                setSeen(true);
              }}
              aria-label={`Notifications (${notices.length})`}
            >
              <Bell size={18} />
              {!seen && notices.length > 0 && <i className="as-dot">{notices.length}</i>}
            </button>
            {bell && (
              <div className="as-pop" role="dialog" aria-label="Notifications">
                <header>
                  <strong>Notifications</strong>
                  <small>{notices.length} new</small>
                </header>
                {notices.length === 0 && <p className="as-pop__empty">You're all caught up.</p>}
                <ul>
                  {notices.map((n) => (
                    <li key={n.id}>
                      <button onClick={() => n.go && go(n.go)}>
                        <strong>{n.title}</strong>
                        <span>{n.body}</span>
                        <small>{n.when}</small>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          <a className="as-site" href={SITE_URL} target="_blank" rel="noreferrer">
            View site <ExternalLink size={14} />
          </a>
        </header>

        <main className="as-page" key={active}>
          {children}
        </main>
      </div>
    </div>
  );
}

/** Shared page-section helpers for admin screens. */
export function AdminCard({ title, sub, action, children, className = '' }: { title?: ReactNode; sub?: string; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`as-card ${className}`}>
      {(title || action) && (
        <header className="as-card__head">
          <div>
            {title && <h2>{title}</h2>}
            {sub && <p>{sub}</p>}
          </div>
          {action}
        </header>
      )}
      {children}
    </section>
  );
}
