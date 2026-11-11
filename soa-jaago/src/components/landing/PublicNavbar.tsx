import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Search, ChevronDown, Calendar, Menu, X, LogIn } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import PillNav from '../ui/PillNav';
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
  const { language, setLanguage, events } = useApp();
  const location = useLocation();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [eventsOpen, setEventsOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  const upcomingCount = events.filter(e => e.status === 'UPCOMING').length;
  const liveCount = events.filter(e => e.status === 'LIVE').length;
  const pastCount = events.filter(e => e.status === 'COMPLETED').length;
  const totalBadge = upcomingCount + liveCount;

  return (
    <header className="public-navbar-header">
      <div className="public-navbar-container">
        {/* Brand / Logo */}
        <Link to="/" className="navbar-brand">
          <img
            src="/images/jaago-logo.jpg"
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
            theme="jaago-white"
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

          {/* Events Dropdown with Constant 1s Shine */}
          <div
            className="events-menu-wrapper"
            onMouseEnter={() => setEventsOpen(true)}
            onMouseLeave={() => setEventsOpen(false)}
          >
            <button
              className={`events-trigger-btn ${eventsOpen ? 'open' : ''}`}
              onClick={() => setEventsOpen(!eventsOpen)}
              aria-expanded={eventsOpen}
            >
              <Calendar size={15} />
              <span>Events</span>
              {totalBadge > 0 && <span className="events-counter-pill">{totalBadge}</span>}
              <ChevronDown size={13} className={`chevron-icon ${eventsOpen ? 'rotate' : ''}`} />
            </button>

            {eventsOpen && (
              <div className="events-dropdown-card">
                <div className="events-dropdown-header">
                  <span>Explore SOA Events</span>
                </div>
                <Link
                  to="/events?filter=live"
                  className="events-item-row"
                  onClick={() => setEventsOpen(false)}
                >
                  <span className="event-status-indicator live" />
                  <div className="event-item-info">
                    <span className="event-item-name">Current Events</span>
                    <span className="event-item-sub">Live activities now</span>
                  </div>
                  <span className="event-count-badge live">{liveCount}</span>
                </Link>

                <Link
                  to="/events?filter=upcoming"
                  className="events-item-row"
                  onClick={() => setEventsOpen(false)}
                >
                  <span className="event-status-indicator upcoming" />
                  <div className="event-item-info">
                    <span className="event-item-name">Upcoming Events</span>
                    <span className="event-item-sub">Scheduled drives & meets</span>
                  </div>
                  <span className="event-count-badge upcoming">{upcomingCount}</span>
                </Link>

                <Link
                  to="/events?filter=past"
                  className="events-item-row"
                  onClick={() => setEventsOpen(false)}
                >
                  <span className="event-status-indicator past" />
                  <div className="event-item-info">
                    <span className="event-item-name">Past Events</span>
                    <span className="event-item-sub">Completed archives</span>
                  </div>
                  <span className="event-count-badge past">{pastCount}</span>
                </Link>

                <div className="events-dropdown-footer">
                  <Link to="/events" onClick={() => setEventsOpen(false)}>
                    View All Events →
                  </Link>
                </div>
              </div>
            )}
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

          {/* Login Button */}
          <Link to="/login" className="navbar-login-btn">
            <LogIn size={15} />
            <span>Login</span>
          </Link>

          {/* Mobile Menu Hamburger */}
          <button
            className="navbar-hamburger-btn"
            onClick={() => setMobileOpen(!mobileOpen)}
            aria-label="Toggle navigation menu"
          >
            {mobileOpen ? <X size={22} /> : <Menu size={22} />}
          </button>
        </div>
      </div>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="mobile-drawer-backdrop" onClick={() => setMobileOpen(false)}>
          <div className="mobile-drawer-card" onClick={e => e.stopPropagation()}>
            <div className="mobile-drawer-brand">
              <img src="/images/jaago-logo.jpg" alt="JAAGO Logo" className="navbar-brand-logo" />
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
