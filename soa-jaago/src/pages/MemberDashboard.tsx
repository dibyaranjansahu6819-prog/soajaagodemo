// SOA JAAGO — Member dashboard (v3): a community participation & volunteering platform.
// Four sections in the nav: Home (with opportunities) · Learn & Act · Community · My Impact.
// Profile opens from the avatar; ?tab=opportunities still deep-links to Home's opportunity panel.
// There is no JAAGO score: contributions are recorded once verified (QR attendance, checked donations, approved skill work).
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Home, BookOpenCheck, Users, BarChart3, LogOut, X, CircleCheck } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { getProfile, isSignedIn, saveProfile, signOut } from '../member/memberAuth';
import type { MemberProfile } from '../member/memberAuth';
import { impactStats, readActivities, writeActivities } from '../member/memberImpact';
import { MISSIONS } from '../data/mockData';
import type { MyActivity } from '../member/memberImpact';
import HomeTab from '../member/dashboard/HomeTab';
import LearnTab from '../member/dashboard/LearnTab';
import CommunityPage from './CommunityPage';
import ImpactTab from '../member/dashboard/ImpactTab';
import ProfileTab from '../member/dashboard/ProfileTab';
import type { DashCtx, OppView, Tab } from '../member/dashboard/shared';
import { useDashboardFx } from '../member/dashboard/fx';
import LiquidNavbar from '../components/ui/LiquidNavbar';
import type { LiquidNavItem, NimbusFx } from '../components/ui/LiquidNavbar';
import { useTheme } from 'next-themes';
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

/** Home icon with a door that lights up when tapped (from the Nimbus Waterline set). */
const NAV_HOME_ICON = (
  <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M3.5 11.2 12 4l8.5 7.2" />
    <path d="M6 9.6V20h12V9.6" />
    <path className="nv-door" d="M10 20v-5h4v5Z" />
  </svg>
);

/** Liquid navbar items — each icon plays its own small scene when tapped. */
const NAV_FX: Record<string, NimbusFx> = { home: 'glow', learn: 'pop', community: 'wave', impact: 'spin' };
const NAV_ITEMS: LiquidNavItem[] = TABS.map(({ key, label, icon: Icon }) => ({
  label,
  icon: key === 'home' ? NAV_HOME_ICON : <Icon size={18} strokeWidth={1.9} />,
  fx: NAV_FX[key] ?? 'pop',
}));

/** Every tab reachable by ?tab= (profile via the avatar; opportunities lives on Home). */
const TAB_KEYS: Tab[] = ['home', 'opportunities', 'learn', 'community', 'impact', 'profile'];
const normalizeTab = (t: Tab): Tab => (t === 'opportunities' ? 'home' : t);

/** One-time migration: missions joined in the previous dashboard become registrations. */
function migrateJoined(list: MyActivity[]): MyActivity[] {
  try {
    const old: string[] = JSON.parse(localStorage.getItem('jaago_member_joined') || '[]');
    if (!old.length) return list;
    localStorage.removeItem('jaago_member_joined');
    const extra = old
      .filter((id) => !list.some((a) => a.refId === id))
      .map((id) => {
        const m = MISSIONS.find((x) => x.id === id);
        return {
          id: `mig-${id}`,
          refId: id,
          kind: 'mission' as const,
          title: m?.title ?? 'JAAGO mission',
          when: m ? `${m.startDate} – ${m.endDate}` : 'Registered earlier',
          status: 'upcoming' as const,
        };
      });
    const next = [...extra, ...list];
    writeActivities(next);
    return next;
  } catch {
    return list;
  }
}

export default function MemberDashboard() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const { login, logout } = useApp();
  const [profile, setProfile] = useState<MemberProfile | null>(() => getProfile());
  const initialTab = params.get('tab') as Tab | null;
  const [tab, setTab] = useState<Tab>(initialTab && TAB_KEYS.includes(initialTab) ? normalizeTab(initialTab) : 'home');
  // set when something asks for the opportunities panel, so Home scrolls to it instead of the top
  const scrollToOpps = useRef(initialTab === 'opportunities');
  const [oppView, setOppView] = useState<OppView>('volunteer');
  const [activities, setActivities] = useState<MyActivity[]>(() => migrateJoined(readActivities()));
  const [toast, setToast] = useState<{ title: string; body?: string } | null>(null);
  const toastTimer = useRef<number | undefined>(undefined);

  useEffect(() => {
    if (!isSignedIn()) {
      navigate('/login');
      return;
    }
    login('member');
    if (params.get('welcome') === '1') {
      notify('Welcome to SOA JAAGO', 'Your membership card is ready under Profile.');
      setParams({});
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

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

  const stats = useMemo(() => (profile ? impactStats(profile) : null), [profile]);
  const mainRef = useRef<HTMLElement>(null);
  const topRef = useRef<HTMLElement>(null);
  useDashboardFx(mainRef, topRef, `${tab}-${Boolean(profile)}`);
  const { resolvedTheme } = useTheme();

  if (!profile || !stats) return null;

  const commit = (next: MyActivity[]) => {
    setActivities(next);
    writeActivities(next);
  };

  const ctx: DashCtx = {
    profile,
    stats,
    activities,
    addActivity: (a) => commit([{ ...a, id: `act-${Date.now()}` }, ...activities.filter((x) => x.refId !== a.refId)]),
    updateActivity: (refId, patch) => commit(activities.map((a) => (a.refId === refId ? { ...a, ...patch } : a))),
    removeActivity: (refId) => commit(activities.filter((a) => a.refId !== refId)),
    hasActivity: (refId) => activities.find((a) => a.refId === refId),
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
    saveProfile: (p) => {
      saveProfile(p);
      setProfile(p);
    },
  };

  const handleSignOut = () => {
    signOut();
    logout();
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
            <LiquidNavbar
              items={NAV_ITEMS}
              active={TABS.findIndex((t) => t.key === tab)}
              onChange={(i) => setTab(TABS[i].key)}
              tone={resolvedTheme === 'dark' ? 'dark' : 'light'}
            />
          </div>
          <div className="mdx-me">
            <SunMoonThemeToggle size={36} />
            <button className={`mdx-avatar${tab === 'profile' ? ' is-on' : ''}`} onClick={() => setTab('profile')} aria-label="Open profile" title="My profile">
              <img src={profile.avatar} alt="" />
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
