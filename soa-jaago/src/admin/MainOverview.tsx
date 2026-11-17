// Main admin → Overview: what needs attention today, live status, team and trends.
import type { LucideIcon } from 'lucide-react';
import {
  Users, Rocket, CalendarCheck, Clock, Gift, ClipboardCheck, ImageUp, ShieldAlert, Siren, Radio, UserCog, ArrowRight,
  Clapperboard, ScanLine, Megaphone, CheckCircle2,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { GLOBAL_STATS, ACTIVITY_FEED, AI_FLAGGED_POSTS, EIGHT_PILLARS } from '../data/mockData';
import type { ApprovalRequest } from '../data/mockData';
import { getLocalAdmins, TEAM_LABEL } from './adminAuth';
import { readCheckins } from './AttendanceScanner';
import { AdminCard } from './AdminShell';
import './adminHome.css';

/** Tiny trend line for KPI cards. */
function Spark({ data, color }: { data: number[]; color: string }) {
  const max = Math.max(...data);
  const min = Math.min(...data);
  const pts = data.map((v, i) => `${(i / (data.length - 1)) * 100},${30 - ((v - min) / Math.max(1, max - min)) * 26 - 2}`).join(' ');
  return (
    <svg className="mo-spark" viewBox="0 0 100 30" preserveAspectRatio="none" aria-hidden="true">
      <polyline points={pts} fill="none" stroke={color} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

const KPIS: { label: string; value: string; trend: string; icon: LucideIcon; color: string; data: number[] }[] = [
  { label: 'Members', value: GLOBAL_STATS.totalMembers.toLocaleString(), trend: '+23 this month', icon: Users, color: '#2563eb', data: [610, 640, 668, 702, 735, 760, 789, 812] },
  { label: 'Active missions', value: String(GLOBAL_STATS.activeMissions), trend: '3 awaiting check', icon: Rocket, color: '#f97316', data: [30, 33, 31, 36, 38, 37, 40, 42] },
  { label: 'Events held', value: String(GLOBAL_STATS.eventsConducted), trend: '+12 this month', icon: CalendarCheck, color: '#16a34a', data: [98, 107, 115, 124, 133, 141, 149, 156] },
  { label: 'Verified hours', value: GLOBAL_STATS.volunteerHoursLogged.toLocaleString(), trend: '+18% vs last month', icon: Clock, color: '#0891b2', data: [24, 26, 27, 30, 31, 34, 36, 38.4] },
  { label: 'Items donated', value: `${GLOBAL_STATS.itemsDonated.toLocaleString()}+`, trend: '+230 this month', icon: Gift, color: '#7c3aed', data: [700, 760, 820, 880, 950, 1020, 1110, 1200] },
];

/** ✎ SAMPLE — volunteer hours per pillar this term (replace with real totals from the database). */
const PILLAR_HOURS = [420, 960, 3120, 2480, 1890, 740, 310, 1160];

export default function MainOverview({ go, posterRequests, adminName }: { go: (key: string) => void; posterRequests: ApprovalRequest[]; adminName: string }) {
  const { approvals, sos, toggleSOS, events } = useApp();
  const pendingVerify = approvals.filter((a) => a.status === 'PENDING').length;
  const pendingPosters = posterRequests.filter((r) => r.status === 'PENDING').length;
  const flagged = AI_FLAGGED_POSTS.length;
  const live = events.filter((e) => e.status === 'LIVE');
  const admins = getLocalAdmins();
  const checkins = readCheckins();
  const hour = new Date().getHours();
  const greet = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
  const maxP = Math.max(...PILLAR_HOURS);

  const attention: { key: string; icon: LucideIcon; title: string; body: string; count: number; tone: string }[] = [
    { key: 'verify', icon: ClipboardCheck, title: 'Verify hours & proofs', body: 'Hours, photo proofs and donations waiting for a decision', count: pendingVerify, tone: '#2563eb' },
    { key: 'local-requests', icon: ImageUp, title: 'Poster requests', body: 'Hero posters sent by the event team', count: pendingPosters, tone: '#ea580c' },
    { key: 'flagged', icon: ShieldAlert, title: 'Flagged posts', body: 'Reported posts & replies, most-reported first', count: flagged, tone: '#dc2626' },
  ];
  const allClear = attention.every((a) => a.count === 0);

  return (
    <div className="mo">
      {/* Hero */}
      <section className="mo-hero">
        <div>
          <span className="mo-hero__eyebrow">{greet}, {adminName}</span>
          <h2>{allClear ? 'Everything is up to date.' : 'Here’s what needs you today.'}</h2>
          <div className="mo-hero__chips">
            <button onClick={() => go('verify')}>
              <ClipboardCheck size={14} /> {pendingVerify} to verify
            </button>
            <button onClick={() => go('local-requests')}>
              <ImageUp size={14} /> {pendingPosters} poster request{pendingPosters === 1 ? '' : 's'}
            </button>
            <button onClick={() => go('events')}>
              <Radio size={14} /> {live.length} live event{live.length === 1 ? '' : 's'}
            </button>
            <button className={sos.active ? 'is-sos' : ''} onClick={() => go('sos')}>
              <Siren size={14} /> SOS {sos.active ? 'active' : 'off'}
            </button>
          </div>
        </div>
        <div className="mo-quick">
          {[
            { k: 'events', label: 'Update hero posters', icon: ImageUp },
            { k: 'missions', label: 'Create a mission', icon: Rocket },
            { k: 'local-admins', label: 'Add a local admin', icon: UserCog },
            { k: 'videos', label: 'Add a video link', icon: Clapperboard },
          ].map((q) => (
            <button key={q.k} onClick={() => go(q.k)}>
              <q.icon size={17} />
              <span>{q.label}</span>
              <ArrowRight size={14} />
            </button>
          ))}
        </div>
      </section>

      {/* KPIs */}
      <div className="mo-kpis">
        {KPIS.map((k) => (
          <div key={k.label} className="mo-kpi" style={{ ['--c' as string]: k.color }}>
            <div className="mo-kpi__top">
              <span className="mo-kpi__icon">
                <k.icon size={17} />
              </span>
              <small>{k.label}</small>
            </div>
            <strong>{k.value}</strong>
            <Spark data={k.data} color={k.color} />
            <em>{k.trend}</em>
          </div>
        ))}
      </div>

      <div className="as-grid as-grid--main">
        <AdminCard title="Needs your attention" sub="Clear these and the site stays fresh and trusted">
          {allClear ? (
            <p className="mo-clear">
              <CheckCircle2 size={18} /> Nothing waiting. Nice work.
            </p>
          ) : (
            <ul className="mo-todo">
              {attention.map((a) => (
                <li key={a.key} style={{ ['--c' as string]: a.tone }}>
                  <span className="mo-todo__icon">
                    <a.icon size={18} />
                  </span>
                  <div>
                    <strong>{a.title}</strong>
                    <small>{a.body}</small>
                  </div>
                  <b className={a.count ? '' : 'is-zero'}>{a.count}</b>
                  <button className="as-btn as-btn--ghost" onClick={() => go(a.key)} disabled={!a.count}>
                    {a.count ? 'Review' : 'Done'}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </AdminCard>

        <AdminCard
          className={`mo-sos${sos.active ? ' is-on' : ''}`}
          title={
            <>
              <Siren size={18} /> JAAGO SOS
            </>
          }
          action={<span className={`as-pill ${sos.active ? 'is-red' : ''}`}>{sos.active ? '● ACTIVE' : 'OFF'}</span>}
        >
          {sos.active ? (
            <>
              <p className="mo-sos__msg">{sos.message}</p>
              <p className="as-muted">
                {sos.type} · {sos.respondedCount} members responded
              </p>
            </>
          ) : (
            <p className="as-muted">No emergency alert is showing. When nothing is urgent, the landing strip shows “JAAGO NOW” with live and upcoming events instead.</p>
          )}
          <div className="mo-sos__actions">
            <button className={`as-btn${sos.active ? ' as-btn--danger' : ''}`} onClick={toggleSOS}>
              {sos.active ? 'Resolve & turn off' : 'Turn SOS on'}
            </button>
            <button className="as-btn as-btn--ghost" onClick={() => go('sos')}>
              Edit message
            </button>
          </div>
        </AdminCard>
      </div>

      <div className="as-grid as-grid--2">
        <AdminCard title="Live right now" sub="Events marked live on the landing page" action={<button className="as-btn as-btn--ghost" onClick={() => go('events')}>Manage</button>}>
          {live.length === 0 && <p className="as-muted">No live events. Mark one live from Events & Posters.</p>}
          <ul className="mo-live">
            {live.map((e) => {
              const pct = e.volunteers ? Math.round((e.volunteers.current / e.volunteers.total) * 100) : 0;
              return (
                <li key={e.id}>
                  <img src={e.image} alt="" />
                  <div>
                    <strong>{e.title}</strong>
                    <small>
                      {e.venue} · {e.startTime}
                    </small>
                    {e.volunteers && (
                      <div className="as-meter">
                        <span style={{ width: `${pct}%` }} />
                      </div>
                    )}
                  </div>
                  {e.volunteers && (
                    <b>
                      {e.volunteers.current}/{e.volunteers.total}
                    </b>
                  )}
                </li>
              );
            })}
          </ul>
          <p className="mo-scan">
            <ScanLine size={15} /> {checkins.length} QR check-in{checkins.length === 1 ? '' : 's'} today on this device
          </p>
        </AdminCard>

        <AdminCard title="Local admin team" sub="Attendance desk scans QR codes · event team sends poster updates" action={<button className="as-btn as-btn--ghost" onClick={() => go('local-admins')}>Manage</button>}>
          <ul className="mo-team">
            {admins.map((a) => (
              <li key={a.id}>
                <span className={`mo-team__av is-${a.team}`}>{a.team === 'attendance' ? <ScanLine size={16} /> : <Megaphone size={16} />}</span>
                <div>
                  <strong>{a.name}</strong>
                  <small>
                    {a.team ? TEAM_LABEL[a.team] : 'Local admin'} · {a.email}
                  </small>
                </div>
                <span className={`as-pill ${a.active ? 'is-green' : ''}`}>{a.active ? 'Active' : 'Disabled'}</span>
              </li>
            ))}
          </ul>
        </AdminCard>
      </div>

      <div className="as-grid as-grid--2">
        <AdminCard title="Verified hours by pillar" sub="This term · sample figures until the database is connected">
          <ul className="mo-pillars">
            {EIGHT_PILLARS.map((p, i) => (
              <li key={p}>
                <span>{p}</span>
                <div className="as-meter">
                  <span style={{ width: `${(PILLAR_HOURS[i] / maxP) * 100}%` }} />
                </div>
                <b>{PILLAR_HOURS[i].toLocaleString()}</b>
              </li>
            ))}
          </ul>
        </AdminCard>

        <AdminCard title="Recent activity" action={<button className="as-btn as-btn--ghost" onClick={() => go('analytics')}>Analytics</button>}>
          <ul className="mo-feed">
            {ACTIVITY_FEED.map((a) => (
              <li key={a.id}>
                <i style={{ background: a.color }} />
                <div>
                  <strong>{a.text}</strong>
                  <small>{a.meta}</small>
                </div>
              </li>
            ))}
          </ul>
        </AdminCard>
      </div>
    </div>
  );
}
