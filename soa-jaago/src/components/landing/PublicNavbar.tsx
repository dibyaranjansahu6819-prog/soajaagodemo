import { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Search, Calendar, Menu, X, LogIn } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { useEvents } from '../../lib/publicData';
import PillNav from '../ui/PillNav';
import SunMoonThemeToggle from '../ui/SunMoonThemeToggle';
import { useTheme } from '../../lib/theme';
import type { PillNavItem } from '../ui/PillNav';
import './PublicNavbar.css';

const LANGS: { code: 'en' | 'hi' | 'or'; label: string }[] = [
  { code: 'en', label: 'EN' },
  { code: 'hi', label: 'हिंदी' },
  { code: 'or', label: 'ଓଡ଼ିଆ' },
];

const NAV_ITEMS: PillNavItem[] = [
  { label: 'Home', href: '/' },
  { label: 'Community', href: '/community' },
  { label: 'Our Story', href: '/about' },
  { label: 'Why JAAGO?', href: '/why-jaago' },
];

export default function PublicNavbar() {
  const { language, setLanguage } = useApp();
  const { data: events } = useEvents();
  const location = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const menuBtnRef = useRef<HTMLButtonElement>(null);

  // Mobile drawer: Escape closes it and focus goes back to the menu button.
  useEffect(() => {
    if (!mobileOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      setMobileOpen(false);
      menuBtnRef.current?.focus();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mobileOpen]);

  const upcomingCount = events.filter(e => e.status === 'UPCOMING').length;
  const liveCount = events.filter(e => e.status === 'LIVE').length;
  const totalBadge = upcomingCount + liveCount;

  const { resolvedTheme } = useTheme();

  return (
    <header className="public-navbar-header">
      <div className="public-navbar-container">
        {/* Brand / Logo */}
        <Link to="/" className="navbar-brand">
          <img
            src="/images/jaago-logo.png"
            alt="JAAGO Logo"
            className="navbar-brand-logo"
            onError={(e) => {
              (e.target as HTMLElement).style.display = 'none';
            }}
          />
          <div className="navbar-brand-text">
            <span className="navbar-brand-title">Jaago</span>
            <span className="navbar-brand-tagline">उद्धरेदात्मनात्मानम्</span>
          </div>
        </Link>

        {/* Central Pill Navigation */}
        <div className="navbar-center-pill">
          <PillNav
            items={NAV_ITEMS}
            activeHref={location.pathname}
            linkComponent={Link}
            theme={resolvedTheme === 'dark' ? 'jaago-night' : 'jaago-white'}
            itemStyle="pill"
            hoverEffect="fill"
            indicator="pill"
            layout="joined"
            surface="glass"
            size="md"
            collapse="never"
          />
        </div>

        {/* Right Section: Search, Events, Language, Login */}
        <div className="navbar-right-controls">
          {/* Search Trigger */}
          <div className="search-wrapper">
            <button
              className="navbar-icon-btn"
              onClick={() => setSearchOpen(!searchOpen)}
              aria-label="Search"
              title="Search"
            >
              <Search size={17} />
            </button>
            {searchOpen && (
              <div className="search-dropdown-popover">
                <input
                  type="text"
                  placeholder="Search missions, events, members..."
                  value={searchQuery}
                  onChange={e => setSearchQuery(e.target.value)}
                  autoFocus
                  className="search-input"
                />
              </div>
            )}
          </div>

          {/* Events — a single button to /events (with the shine) */}
          <div className="events-menu-wrapper">
            <Link to="/events" className={`events-trigger-btn${location.pathname.startsWith('/events') ? ' open' : ''}`}>
              <Calendar size={15} />
              <span>Events</span>
              {liveCount > 0 && (
                <span className="events-counter-pill" title={`${liveCount} live now`}>
                  {liveCount} live
                </span>
              )}
            </Link>
          </div>

          {/* Language Selector */}
          <div className="lang-switcher-pill">
            {LANGS.map(l => (
              <button
                key={l.code}
                className={`lang-pill-item ${language === l.code ? 'active' : ''}`}
                onClick={() => setLanguage(l.code)}
                type="button"
              >
                {l.label}
              </button>
            ))}
          </div>

          {/* Light / dark theme */}
          <SunMoonThemeToggle size={38} />

          {/* Login Button */}
          <Link to="/login" className="navbar-login-btn">
            <LogIn size={15} />
            <span>Login</span>
          </Link>

          {/* Mobile Menu Hamburger */}
          <button
            ref={menuBtnRef}
            type="button"
            className="navbar-hamburger-btn"
            onClick={() => setMobileOpen(!mobileOpen)}
            aria-label={mobileOpen ? 'Close site menu' : 'Open site menu'}
            aria-expanded={mobileOpen}
            aria-controls="public-mobile-drawer"
          >
            {mobileOpen ? <X size={22} /> : <Menu size={22} />}
          </button>
        </div>
      </div>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="mobile-drawer-backdrop" onClick={() => setMobileOpen(false)}>
          <div id="public-mobile-drawer" className="mobile-drawer-card" role="dialog" aria-label="Site menu" onClick={e => e.stopPropagation()}>
            <div className="mobile-drawer-brand">
              <img src="/images/jaago-logo.png" alt="JAAGO Logo" className="navbar-brand-logo" />
              <div className="navbar-brand-text">
                <span className="navbar-brand-title">Jaago</span>
                <span className="navbar-brand-tagline">उद्धरेदात्मनात्मानम्</span>
              </div>
            </div>

            <nav className="mobile-drawer-links">
              {NAV_ITEMS.map(item => (
                <Link
                  key={item.href}
                  to={item.href || '/'}
                  className={`mobile-drawer-link ${location.pathname === item.href ? 'active' : ''}`}
                  onClick={() => setMobileOpen(false)}
                >
                  {item.label}
                </Link>
              ))}
              <Link
                to="/events"
                className="mobile-drawer-link"
                onClick={() => setMobileOpen(false)}
              >
                <span>Events</span>
                {totalBadge > 0 && <span className="events-counter-pill">{totalBadge}</span>}
              </Link>
            </nav>

            <div className="mobile-drawer-footer">
              <div className="mobile-lang-row">
                {LANGS.map(l => (
                  <button
                    key={l.code}
                    className={`lang-pill-item ${language === l.code ? 'active' : ''}`}
                    onClick={() => setLanguage(l.code)}
                  >
                    {l.label}
                  </button>
                ))}
              </div>

              <Link
                to="/login"
                className="mobile-login-btn"
                onClick={() => setMobileOpen(false)}
              >
                <LogIn size={16} />
                <span>Login to Portal</span>
              </Link>
            </div>
          </div>
        </div>
      )}
    </header>
  );
}
