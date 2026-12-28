import { useCallback, useEffect, useState } from 'react';
import {
  Home, Rocket, Calendar, Users, CheckSquare, AlertTriangle, Gift, FileWarning,
  ClipboardList, Trophy, BarChart3, Settings, UserCog, ShieldCheck, Clapperboard, Megaphone, Images, BookOpen, MapPinned, Hash, UsersRound, X, History,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import AdminShell from '../admin/AdminShell';
import type { NavGroup, AdminNotice } from '../admin/AdminShell';
import MainOverview from '../admin/MainOverview';
import LocalAdminManager from '../admin/LocalAdminManager';
import GalleryPanel from '../admin/GalleryPanel';
import LearningContentManager from '../admin/LearningContentManager';
import MapManager from '../admin/MapManager';
import StatsManager from '../admin/StatsManager';
import TeamManager from '../admin/TeamManager';
import MilestonesManager from '../admin/MilestonesManager';
import VideoLibraryManager from '../admin/VideoLibraryManager';
import TrustManager from '../admin/TrustManager';
import {
  AnalyticsPanel, DonationsPanel, EventsPanel, HonourPanel, MembersPanel, MissionsPanel, PostersPanel, ReportsPanel,
  SettingsPanel, SosPanel, VerifyPanel, VoicesToolsPanel,
} from '../admin/panels';
import { endAdminSession, getAdminSession } from '../admin/adminAuth';
import { aGet, adminSignOut, restoreAdmin } from '../admin/adminApi';
import '../components/layout/dashboardShared.css';
import './AdminDashboard.css';

interface Counts {
  verify: number;
  posters: number;
  reports: number;
  sos: string | null;
}

const countOf = (d: unknown) => {
  const x = d as { count?: number; results?: unknown[] } | unknown[] | null;
  if (Array.isArray(x)) return x.length;
  return x?.count ?? x?.results?.length ?? 0;
};

/** Main admin workspace. Every panel reads and writes through the API (src/admin/panels.tsx). */
export default function AdminDashboard() {
  const navigate = useNavigate();
  const [activeKey, setActiveKey] = useState('overview');
  const [counts, setCounts] = useState<Counts>({ verify: 0, posters: 0, reports: 0, sos: null });
  // small confirmation toast instead of browser alert() pop-ups
  const [toast, setToast] = useState('');
  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(''), 3600);
    return () => window.clearTimeout(t);
  }, [toast]);

  /** The red badges in the sidebar: what is waiting right now. */
  const refreshCounts = useCallback(async () => {
    try {
      await restoreAdmin();
      const [verify, posters, reports, sos] = await Promise.all([
        aGet<{ pending: number }>('admin/verification/summary/').catch(() => ({ pending: 0 })),
        aGet('posters/admin/', { status: 'PENDING' }).catch(() => null),
        aGet('admin/moderation/', { limit: 1 }).catch(() => null),
        aGet('admin/sos/', { pageSize: 20 }).catch(() => null),
      ]);
      const active = ((sos as { results?: { active: boolean; message: string }[] } | null)?.results ?? []).find((s) => s.active);
      setCounts({ verify: verify.pending, posters: countOf(posters), reports: countOf(reports), sos: active?.message ?? null });
    } catch {
      /* the badges stay as they were */
    }
  }, []);
  useEffect(() => {
    void refreshCounts();
  }, [refreshCounts, activeKey]);

  const session = getAdminSession();
  const notify = useCallback((msg: string) => {
    setToast(msg);
    void refreshCounts();
  }, [refreshCounts]);

  /** Grouped navigation — what a main admin actually needs, in the order they use it. */
  const NAV_GROUPS: NavGroup[] = [
    { label: 'Today', items: [{ key: 'overview', label: 'Overview', icon: Home }] },
    {
      label: 'Approvals',
      items: [
        { key: 'verify', label: 'Verify hours & proofs', icon: CheckSquare, badge: counts.verify || undefined, tone: 'red', hint: 'verification queue attendance donations' },
        { key: 'local-requests', label: 'Poster requests', icon: ClipboardList, badge: counts.posters || undefined, tone: 'red', hint: 'local admin event team hero' },
        { key: 'flagged', label: 'Voices report queue', icon: FileWarning, badge: counts.reports || undefined, tone: 'red', hint: 'reported posts replies moderation' },
      ],
    },
    {
      label: 'Run JAAGO',
      items: [
        { key: 'events', label: 'Events & hero posters', icon: Calendar, hint: 'live poster carousel landing' },
        { key: 'missions', label: 'Missions', icon: Rocket },
        { key: 'sos', label: 'SOS control', icon: AlertTriangle, badge: counts.sos ? 'ON' : undefined, tone: 'red', hint: 'emergency alert' },
        { key: 'donations', label: 'Donations', icon: Gift },
      ],
    },
    {
      label: 'People',
      items: [
        { key: 'members', label: 'Members & volunteers', icon: Users },
        { key: 'trust', label: 'Trust & vouch chain', icon: ShieldCheck, hint: 'voices trusted members vouch' },
        { key: 'local-admins', label: 'Local admins', icon: UserCog, hint: 'attendance events team accounts' },
      ],
    },
    {
      label: 'Content',
      items: [
        { key: 'voices', label: 'Polls & updates', icon: Megaphone, hint: 'voices poll official update notice' },
        { key: 'map', label: 'Map & impact', icon: MapPinned, hint: 'impact map pins initiatives themes growth chart markers' },
        { key: 'stats', label: 'Live impact numbers', icon: Hash, hint: 'people reached trees planted verified hours missions completed counters stats' },
        { key: 'learning', label: 'Learn & Act content', icon: BookOpen, hint: 'quiz riddle skill bites manuals learning paths' },
        { key: 'gallery', label: 'Submission gallery', icon: Images, hint: 'photos upload gallery images' },
        { key: 'videos', label: 'Video library', icon: Clapperboard, hint: 'youtube explore more videos' },
        { key: 'hall-of-fame', label: 'Honour wall', icon: Trophy, hint: 'hall of fame legends' },
        { key: 'team', label: 'Our team', icon: UsersRound, hint: 'meet our team our story about page people designation photo' },
        { key: 'journey', label: 'Our Journey (timeline)', icon: History, hint: 'milestones our story about page history timeline' },
      ],
    },
    {
      label: 'Insights & system',
      items: [
        { key: 'analytics', label: 'Analytics', icon: BarChart3 },
        { key: 'settings', label: 'Platform settings', icon: Settings },
      ],
    },
  ];

  const notices: AdminNotice[] = [
    ...(counts.posters ? [{ id: 'posters', title: 'Poster requests', body: `${counts.posters} waiting for a decision`, when: 'Now', go: 'local-requests' }] : []),
    ...(counts.verify ? [{ id: 'verify', title: 'Verification queue', body: `${counts.verify} items waiting`, when: 'Now', go: 'verify' }] : []),
    ...(counts.reports ? [{ id: 'reports', title: 'Reported posts', body: `${counts.reports} in the report queue`, when: 'Now', go: 'flagged' }] : []),
    ...(counts.sos ? [{ id: 'sos', title: 'SOS is active', body: counts.sos, when: 'Now', go: 'sos' }] : []),
  ];

  return (
    <AdminShell
      groups={NAV_GROUPS}
      active={activeKey}
      onNav={setActiveKey}
      roleLabel="Main admin"
      user={{ name: session?.name ?? 'Main admin', email: session?.email ?? '' }}
      notices={notices}
      onLogout={async () => {
        await adminSignOut();
        endAdminSession();
        navigate('/login');
      }}
    >
      <div className="admin-dash">
        {activeKey === 'overview' && <MainOverview go={setActiveKey} adminName={session?.name ?? 'Admin'} />}
        {activeKey === 'missions' && <MissionsPanel notify={notify} />}
        {activeKey === 'events' && <EventsPanel notify={notify} />}
        {activeKey === 'members' && <MembersPanel notify={notify} />}
        {activeKey === 'verify' && <VerifyPanel notify={notify} />}
        {activeKey === 'sos' && <SosPanel notify={notify} />}
        {activeKey === 'donations' && <DonationsPanel notify={notify} />}
        {activeKey === 'flagged' && <ReportsPanel notify={notify} />}
        {activeKey === 'local-requests' && <PostersPanel notify={notify} />}
        {activeKey === 'hall-of-fame' && <HonourPanel notify={notify} />}
        {activeKey === 'analytics' && <AnalyticsPanel />}
        {activeKey === 'trust' && <TrustManager notify={notify} />}
        {activeKey === 'local-admins' && <LocalAdminManager />}
        {activeKey === 'voices' && <VoicesToolsPanel notify={notify} />}
        {activeKey === 'map' && <MapManager notify={notify} />}
        {activeKey === 'stats' && <StatsManager notify={notify} />}
        {activeKey === 'team' && <TeamManager notify={notify} />}
        {activeKey === 'journey' && <MilestonesManager notify={notify} />}
        {activeKey === 'learning' && <LearningContentManager notify={notify} />}
        {activeKey === 'gallery' && <GalleryPanel notify={notify} />}
        {activeKey === 'videos' && <VideoLibraryManager />}
        {activeKey === 'settings' && <SettingsPanel notify={notify} />}
      </div>

      {toast && (
        <div className="ad-toast" role="status">
          <span>{toast}</span>
          <button type="button" onClick={() => setToast('')} aria-label="Dismiss">
            <X size={14} />
          </button>
        </div>
      )}
    </AdminShell>
  );
}
