// Main admin → Overview: what needs attention today, live status, team and activity — all read from the API.
import type { LucideIcon } from 'lucide-react';
import {
  Users, Rocket, CalendarCheck, Clock, Gift, ClipboardCheck, ImageUp, ShieldAlert, Siren, Radio, UserCog, ArrowRight,
  Clapperboard, ScanLine, Megaphone, CheckCircle2,
} from 'lucide-react';
import { AdminCard } from './AdminShell';
import { aGet, rows, useAdminData } from './adminApi';
import { TEAM_LABEL } from './adminAuth';
import './adminHome.css';

const countOf = (d: unknown) => {
  const x = d as { count?: number; results?: unknown[] } | unknown[] | null;
  if (Array.isArray(x)) return x.length;
  return x?.count ?? x?.results?.length ?? 0;
};

interface Overview {
  verify: number;
  posters: number;
  reports: number;
  sos: { id: number; type: string; message: string; respondedCount: number } | null;
  live: { id: number; title: string; venue: string; startTime: string; image: string | null; imageUrl: string; volunteersCurrent: number | null; volunteersTotal: number | null }[];
  stats: Record<string, number>;
  team: { id: number; name: string; email: string; team: 'attendance' | 'events'; active: boolean }[];
  hours: { pillar: string; hours: number }[];
  activity: { id: number; actor: string; action: string; target: string; createdAt: string }[];
  checkins: number;
}

const safe = async <T,>(p: Promise<T>, fallback: T): Promise<T> => {
  try {
    return await p;
  } catch {
    return fallback;
  }
};

export default function MainOverview({ go, adminName }: { go: (key: string) => void; adminName: string }) {
  const { data, loading, error, reload } = useAdminData<Overview>(async () => {
    const [verify, posters, reports, sosList, events, stats, team, analytics, activity, today] = await Promise.all([
      safe(aGet<{ pending: number }>('admin/verification/summary/'), { pending: 0 }),
      safe(aGet('posters/admin/', { status: 'PENDING' }), null),
      safe(aGet('admin/moderation/', { limit: 1 }), null),
      safe(aGet('admin/sos/', { pageSize: 20 }), null),
      safe(aGet('admin/events/', { pageSize: 100 }), null),
      safe(aGet<Record<string, number>>('public/stats/'), {}),
      safe(aGet('admin/local-admins/', { pageSize: 20 }), null),
      safe(aGet<{ pillarHours: { pillar: string; hours: number }[] }>('admin/analytics/'), { pillarHours: [] }),
      safe(aGet<Overview['activity']>('admin/activity/'), []),
      safe(aGet<{ total: number }>('attendance/today/', { limit: 1 }), { total: 0 }),
    ]);
    const active = rows<{ id: number; active: boolean; type: string; message: string; respondedCount: number }>(sosList).find((s) => s.active) ?? null;
    return {
      verify: verify.pending,
      posters: countOf(posters),
      reports: countOf(reports),
      sos: active,
      live: rows<Overview['live'][number] & { status: string }>(events).filter((e) => e.status === 'LIVE'),
      stats,
      team: rows<Overview['team'][number]>(team),
      hours: analytics.pillarHours,
      activity,
      checkins: today.total ?? 0,
    };
  });

  const d = data;
  const pendingVerify = d?.verify ?? 0;
  const pendingPosters = d?.posters ?? 0;
  const flagged = d?.reports ?? 0;
  const sos = d?.sos ?? null;
  const live = d?.live ?? [];
  const hour = new Date().getHours();
  const greet = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
  const hours = d?.hours ?? [];
  const maxP = Math.max(1, ...hours.map((h) => h.hours));
  const st = d?.stats ?? {};
  const n = (k: string) => (st[k] ?? 0).toLocaleString();

  const kpis: { label: string; value: string; icon: LucideIcon; color: string }[] = [
    { label: 'Members', value: n('totalMembers'), icon: Users, color: '#2563eb' },
    { label: 'Active missions', value: n('activeMissions'), icon: Rocket, color: '#f97316' },
    { label: 'Events held', value: n('eventsConducted'), icon: CalendarCheck, color: '#16a34a' },
    { label: 'Verified hours', value: n('volunteerHoursLogged'), icon: Clock, color: '#0891b2' },
    { label: 'Items donated', value: n('itemsDonated'), icon: Gift, color: '#7c3aed' },
  ];

  const attention: { key: string; icon: LucideIcon; title: string; body: string; count: number; tone: string }[] = [
    { key: 'verify', icon: ClipboardCheck, title: 'Verify hours & proofs', body: 'Hours, photo proofs and donations waiting for a decision', count: pendingVerify, tone: '#2563eb' },
    { key: 'local-requests', icon: ImageUp, title: 'Poster requests', body: 'Hero posters sent by the event team', count: pendingPosters, tone: '#ea580c' },
    { key: 'flagged', icon: ShieldAlert, title: 'Reported posts', body: 'Reported posts & replies, most-reported first', count: flagged, tone: '#dc2626' },
  ];
  const allClear = attention.every((a) => a.count === 0);

  return (
    <div className="mo">
      {error && (
        <p role="alert" style={{ color: '#b91c1c', padding: 8 }}>
          {error}{' '}
          <button className="as-btn as-btn--ghost" onClick={reload}>
            Try again
          </button>
        </p>
      )}
      <section className="mo-hero">
        <div>
          <span className="mo-hero__eyebrow">
            {greet}, {adminName}
          </span>
          <h2>{loading ? 'Loading…' : allClear ? 'Everything is up to date.' : 'Here’s what needs you today.'}</h2>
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
            <button className={sos ? 'is-sos' : ''} onClick={() => go('sos')}>
              <Siren size={14} /> SOS {sos ? 'active' : 'off'}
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

      <div className="mo-kpis">
        {kpis.map((k) => (
          <div key={k.label} className="mo-kpi" style={{ ['--c' as string]: k.color }}>
            <div className="mo-kpi__top">
              <span className="mo-kpi__icon">
                <k.icon size={17} />
              </span>
              <small>{k.label}</small>
            </div>
            <strong>{k.value}</strong>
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
          className={`mo-sos${sos ? ' is-on' : ''}`}
          title={
            <>
              <Siren size={18} /> JAAGO SOS
            </>
          }
          action={<span className={`as-pill ${sos ? 'is-red' : ''}`}>{sos ? '● ACTIVE' : 'OFF'}</span>}
        >
          {sos ? (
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
            <button className="as-btn as-btn--ghost" onClick={() => go('sos')}>
              {sos ? 'Manage the alert' : 'Open SOS control'}
            </button>
          </div>
        </AdminCard>
      </div>

      <div className="as-grid as-grid--2">
        <AdminCard title="Live right now" sub="Events marked live on the landing page" action={<button className="as-btn as-btn--ghost" onClick={() => go('events')}>Manage</button>}>
          {live.length === 0 && <p className="as-muted">No live events. Mark one live from Events & Posters.</p>}
          <ul className="mo-live">
            {live.map((e) => {
              const total = e.volunteersTotal ?? 0;
              const pct = total ? Math.round(((e.volunteersCurrent ?? 0) / total) * 100) : 0;
              return (
                <li key={e.id}>
                  {(e.image || e.imageUrl) && <img src={e.image || e.imageUrl} alt="" />}
                  <div>
                    <strong>{e.title}</strong>
                    <small>
                      {e.venue} · {e.startTime}
                    </small>
                    {total > 0 && (
                      <div className="as-meter">
                        <span style={{ width: `${pct}%` }} />
                      </div>
                    )}
                  </div>
                  {total > 0 && (
                    <b>
                      {e.volunteersCurrent ?? 0}/{total}
                    </b>
                  )}
                </li>
              );
            })}
          </ul>
          <p className="mo-scan">
            <ScanLine size={15} /> {d?.checkins ?? 0} QR check-in{d?.checkins === 1 ? '' : 's'} today
          </p>
        </AdminCard>

        <AdminCard title="Local admin team" sub="Attendance desk scans QR codes · event team sends poster updates" action={<button className="as-btn as-btn--ghost" onClick={() => go('local-admins')}>Manage</button>}>
          <ul className="mo-team">
            {(d?.team ?? []).map((a) => (
              <li key={a.id}>
                <span className={`mo-team__av is-${a.team}`}>{a.team === 'attendance' ? <ScanLine size={16} /> : <Megaphone size={16} />}</span>
                <div>
                  <strong>{a.name}</strong>
                  <small>
                    {TEAM_LABEL[a.team] ?? 'Local admin'} · {a.email}
                  </small>
                </div>
                <span className={`as-pill ${a.active ? 'is-green' : ''}`}>{a.active ? 'Active' : 'Disabled'}</span>
              </li>
            ))}
            {d && d.team.length === 0 && <p className="as-muted">No local admins yet.</p>}
          </ul>
        </AdminCard>
      </div>

      <div className="as-grid as-grid--2">
        <AdminCard title="Verified hours by pillar" sub="From the verification ledger">
          <ul className="mo-pillars">
            {hours.map((p) => (
              <li key={p.pillar}>
                <span>{p.pillar}</span>
                <div className="as-meter">
                  <span style={{ width: `${(p.hours / maxP) * 100}%` }} />
                </div>
                <b>{p.hours.toLocaleString()}</b>
              </li>
            ))}
          </ul>
        </AdminCard>

        <AdminCard title="Recent activity" action={<button className="as-btn as-btn--ghost" onClick={() => go('analytics')}>Analytics</button>}>
          <ul className="mo-feed">
            {(d?.activity ?? []).map((a) => (
              <li key={a.id}>
                <i style={{ background: '#2563eb' }} />
                <div>
                  <strong>
                    {a.actor} · {a.action}
                  </strong>
                  <small>
                    {a.target} · {new Date(a.createdAt).toLocaleString('en-GB', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}
                  </small>
                </div>
              </li>
            ))}
            {d && d.activity.length === 0 && <p className="as-muted">No admin activity yet.</p>}
          </ul>
        </AdminCard>
      </div>
    </div>
  );
}
