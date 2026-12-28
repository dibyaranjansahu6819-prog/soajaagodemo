'use client';
// SOA JAAGO — Member dashboard (v3): a community participation & volunteering platform.
// Four sections in the nav: Home (with opportunities) · Learn & Act · Community · My Impact.
// Profile opens from the avatar; ?tab=opportunities still deep-links to Home's opportunity panel.
// There is no JAAGO score: contributions are recorded once verified (QR attendance, checked donations, approved skill work).
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import BadgeAvatar from '../member/dashboard/BadgeAvatar';
import { badgeFor } from '../member/memberImpact';
import { ArrowLeft, Home, BookOpenCheck, Users, BarChart3, LogOut, X, CircleCheck } from 'lucide-react';
import { signOut, useSession } from '../member/memberAuth';
import { useMemberHub } from '../member/memberHub';
import { PILLARS } from '../member/memberImpact';
import type { Pillar } from '../member/memberImpact';
import HomeTab from '../member/dashboard/HomeTab';
import LearnTab from '../member/dashboard/LearnTab';
import CommunityPage from './CommunityPage';
import ImpactTab from '../member/dashboard/ImpactTab';
import ProfileTab from '../member/dashboard/ProfileTab';
import type { DashCtx, MemberStats, OppView, Tab } from '../member/dashboard/shared';
import { useDashboardFx } from '../member/dashboard/fx';
import RandomLetterSwap from '../components/ui/RandomLetterSwap';
import { useTheme } from '../lib/theme';
import SunMoonThemeToggle from '../components/ui/SunMoonThemeToggle';
import ShaderWaves from '../components/ui/ShaderWaves';
import { SAND_WAVE_COLORS, SAND_WAVE_COLORS_NIGHT } from '../components/ui/waveColors';
import './MemberDashboard.css';

const TABS: { key: Tab; label: string; icon: typeof Home }[] = [
  // Community = Jaago Voices itself (same page as /community, signed in)
  { key: 'home', label: 'Home', icon: Home },
  { key: 'learn', label: 'Learn & Act', icon: BookOpenCheck },
  { key: 'community', label: 'Community', icon: Users },
  { key: 'impact', label: 'My Impact', icon: BarChart3 },
];

/**
 * Top navigation: text links whose letters swap in a random order on hover, with a pill that
 * slides to the active tab.
 */
function SwapNav({ tab, onChange }: { tab: Tab; onChange: (t: Tab) => void }) {
  const navRef = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const nav = navRef.current;
    const on = nav?.querySelector<HTMLElement>('button.is-on');
    if (!nav || !on) return;
    nav.style.setProperty('--pill-x', `${on.offsetLeft}px`);
    nav.style.setProperty('--pill-w', `${on.offsetWidth}px`);
  }, [tab]);
  return (
    <nav className="mdx-swapnav" ref={navRef} aria-label="Dashboard sections">
      <span className="mdx-swapnav__pill" aria-hidden="true" />
      {TABS.map(({ key, label }) => (
        <button key={key} type="button" className={tab === key ? 'is-on' : ''} aria-current={tab === key ? 'page' : undefined} onClick={() => onChange(key)}>
          <RandomLetterSwap label={label} staggerDuration={0.025} duration={0.6} />
        </button>
      ))}
    </nav>
  );
}

/** Every tab reachable by ?tab= (profile via the avatar; opportunities lives on Home). */
const TAB_KEYS: Tab[] = ['home', 'opportunities', 'learn', 'community', 'impact', 'profile'];
const normalizeTab = (t: Tab): Tab => (t === 'opportunities' ? 'home' : t);

export default function MemberDashboard() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const session = useSession();
  const profile = session.profile;
  const initialTab = params.get('tab') as Tab | null;
  const [tab, setTab] = useState<Tab>(initialTab && TAB_KEYS.includes(initialTab) ? normalizeTab(initialTab) : 'home');
  // set when something asks for the opportunities panel, so Home scrolls to it instead of the top
  const scrollToOpps = useRef(initialTab === 'opportunities');
  const [oppView, setOppView] = useState<OppView>('volunteer');
  const [toast, setToast] = useState<{ title: string; body?: string } | null>(null);
  const toastTimer = useRef<number | undefined>(undefined);

  // members only: send everyone else to sign in (or to finish onboarding)
  useEffect(() => {
    if (session.status === 'out') navigate('/login', { replace: true });
    else if (session.status === 'onboarding') navigate('/onboarding', { replace: true });
  }, [session.status, navigate]);

  useEffect(() => {
    if (session.status === 'in' && params.get('welcome') === '1') {
      notify('Welcome to SOA JAAGO', 'Your membership card is ready under Profile.');
      setParams({});
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session.status]);

  useEffect(() => () => window.clearTimeout(toastTimer.current), []);

  useEffect(() => {
    if (scrollToOpps.current && tab === 'home') {
      scrollToOpps.current = false;
      window.setTimeout(() => document.getElementById('mdp-opps')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60);
      return;
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [tab]);

  function notify(title: string, body?: string) {
    setToast({ title, body });
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 3400);
  }

  const hub = useMemberHub(notify, session.status === 'in');
  const stats = useMemo<MemberStats | null>(() => {
    if (!hub.impact) return null;
    const all = hub.contributions;
    const empty = Object.fromEntries(PILLARS.map((p) => [p, 0])) as Record<Pillar, number>;
    return {
      all,
      verified: all.filter((c) => c.status === 'verified'),
      pending: all.filter((c) => c.status === 'pending'),
      hours: hub.impact.stats.hours,
      missions: hub.impact.stats.missions,
      donations: hub.impact.stats.donations,
      skills: hub.impact.stats.skills,
      pillarCounts: { ...empty, ...hub.impact.pillarCounts },
    };
  }, [hub.impact, hub.contributions]);
  const mainRef = useRef<HTMLElement>(null);
  const topRef = useRef<HTMLElement>(null);
  useDashboardFx(mainRef, topRef, `${tab}-${Boolean(profile)}`);
  const { resolvedTheme } = useTheme();

  if (!profile) return null;
  if (!stats)
    return (
      <div className="mdx mdp" role="status" aria-live="polite" style={{ display: 'grid', placeItems: 'center', minHeight: '60vh', padding: 24, textAlign: 'center' }}>
        {hub.error ? (
          <div>
            <p>{hub.error}</p>
            <button className="mdx-btn" onClick={() => void hub.reload()}>
              Try again
            </button>
          </div>
        ) : (
          <p>Loading your dashboard…</p>
        )}
      </div>
    );

  const ctx: DashCtx = {
    profile,
    stats,
    activities: hub.activities,
    hub,
    hasActivity: (refId) => hub.activities.find((a) => a.refId === refId),
    go: (t, sub) => {
      if (sub) setOppView(sub);
      const next = normalizeTab(t);
      if (t === 'opportunities') {
        if (next === tab) document.getElementById('mdp-opps')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        else scrollToOpps.current = true;
      }
      setTab(next);
    },
    notify,
  };

  const badge = badgeFor(profile).current;

  const handleSignOut = async () => {
    await signOut();
    navigate('/');
  };

  return (
    <div className="mdx mdp">
      {/* the landing page's wave shader in warm sand / sunset peach (dusk version in dark mode) */}
      <div className="mdx-sky" aria-hidden="true">
        <ShaderWaves speed={0.6} drift={0.7} grain={0.16} vignette={0.18} colors={resolvedTheme === 'dark' ? SAND_WAVE_COLORS_NIGHT : SAND_WAVE_COLORS} />
      </div>
      <header className="mdx-top" ref={topRef}>
        <div className="mdx-top__inner">
          <Link to="/" className="mdx-back" aria-label="Back to home">
            <ArrowLeft size={16} />
            <span>Site</span>
          </Link>
          <div className="mdx-brand mdp-brand">
            <img src="/images/jaago-logo.png" alt="" />
            <span>
              SOA <b>JAAGO</b>
            </span>
          </div>
          <div className="mdx-tabs-liquid">
            <SwapNav tab={normalizeTab(tab)} onChange={setTab} />
          </div>
          <div className="mdx-me">
            <SunMoonThemeToggle size={36} />
            {/* profile icon in the colour of the member's current semester badge */}
            <button
              className={`mdx-avatar mdx-avatar--badge${tab === 'profile' ? ' is-on' : ''}`}
              onClick={() => setTab('profile')}
              aria-label={`Open profile (${badge.name} badge)`}
              title={`My profile · ${badge.name} badge`}
              style={{ '--badge': badge.color } as React.CSSProperties}
            >
              {profile.avatar && !profile.avatar.endsWith('jaago-logo.png') ? (
                <img src={profile.avatar} alt="" />
              ) : (
                <BadgeAvatar color={badge.color} />
              )}
            </button>
            <button className="mdx-signout" onClick={handleSignOut} aria-label="Sign out" title="Sign out">
              <LogOut size={16} />
            </button>
          </div>
        </div>
      </header>

      <main className="mdx-main" key={tab} ref={mainRef}>
        {tab === 'home' && <HomeTab ctx={ctx} view={oppView} setView={setOppView} />}
        {tab === 'learn' && <LearnTab ctx={ctx} />}
        {tab === 'community' && <CommunityPage embedded profile={profile} offlineActivities={stats.missions} onOpenProfile={() => setTab('profile')} />}
        {tab === 'impact' && <ImpactTab ctx={ctx} />}
        {tab === 'profile' && <ProfileTab ctx={ctx} />}
      </main>

      {/* Mobile bottom navigation */}
      <nav className="mdp-bottomnav" aria-label="Dashboard sections">
        {TABS.map(({ key, label, icon: Icon }) => (
          <button key={key} className={tab === key ? 'is-on' : ''} onClick={() => setTab(key)} aria-current={tab === key ? 'page' : undefined}>
            <Icon size={19} />
            <span>{label.split(' ')[0]}</span>
          </button>
        ))}
      </nav>

      {toast && (
        <div className="mdx-toast mdp-toast" role="status">
          <span className="mdp-toast__icon">
            <CircleCheck size={18} />
          </span>
          <div>
            <strong>{toast.title}</strong>
            {toast.body && <span>{toast.body}</span>}
          </div>
          <button onClick={() => setToast(null)} aria-label="Dismiss">
            <X size={14} />
          </button>
        </div>
      )}
    </div>
  );
}
