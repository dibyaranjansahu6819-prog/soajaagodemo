// Main admin panels, connected to the API (admin/*, verification, moderation, posters, SOS…).
// Every list is read from the server and every action is a real write; the server audits it. Styling reuses the
// admin dashboard's classes (md-subview, ad-table, btn …).
import { Fragment, useState } from 'react';
import type { ReactNode } from 'react';
import { RefreshCw, Search, ShieldAlert, Upload } from 'lucide-react';
import { BarChart, Bar, XAxis, YAxis, ResponsiveContainer, Cell } from 'recharts';
import { aDelete, aGet, aPatch, aPost, aPut, errorMessage, rows, useAdminData } from './adminApi';
import { EIGHT_PILLARS } from '../data/mockData';
import { PhotoPicker, postWithPhoto } from './PhotoPicker';
import AccountEmail from './AccountEmail';

type Notify = (msg: string) => void;

/** Run a write, report the outcome in the toast, then refresh the panel. */
function useDo(notify: Notify, reload: () => void) {
  return async (fn: () => Promise<unknown>, ok: string) => {
    try {
      await fn();
      notify(ok);
      reload();
    } catch (e) {
      notify(errorMessage(e));
    }
  };
}

function Head({ title, sub, action }: { title: string; sub?: string; action?: ReactNode }) {
  return (
    <div className="md-subview-header">
      <div>
        <h2>{title}</h2>
        {sub && <p>{sub}</p>}
      </div>
      {action}
    </div>
  );
}

function State({ loading, error, retry }: { loading: boolean; error: string | null; retry: () => void }) {
  if (loading) return <p style={{ padding: 16, color: '#64748b' }}>Loading…</p>;
  if (error)
    return (
      <p role="alert" style={{ padding: 16, color: '#b91c1c' }}>
        {error}{' '}
        <button className="btn btn-outline btn-sm" onClick={retry}>
          Try again
        </button>
      </p>
    );
  return null;
}

const Empty = ({ cols, text }: { cols: number; text: string }) => (
  <tr>
    <td colSpan={cols} style={{ textAlign: 'center', padding: 28, color: '#94a3b8' }}>
      {text}
    </td>
  </tr>
);

const fmtDate = (iso?: string | null) => (iso ? new Date(iso).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : '—');

/* ───────────────────────────────── Missions ───────────────────────────────── */

interface MissionRow {
  id: number;
  title: string;
  status: 'Ongoing' | 'Completed' | 'Upcoming';
  pillar: string;
  location: string;
  startDate: string;
  endDate: string;
  volunteersCurrent: number | null;
  volunteersTotal: number | null;
}

interface MissionSquad {
  missionId: number;
  claimedCount: number;
  waitlistedCount: number;
  members: { name: string; email: string; jaagoId: string; role: string; status: 'CLAIMED' | 'WAITLISTED'; joinedAt: string }[];
}

export function MissionsPanel({ notify }: { notify: Notify }) {
  const { data, loading, error, reload } = useAdminData(() => aGet('admin/missions/', { pageSize: 100 }));
  const act = useDo(notify, reload);
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ title: '', pillar: 'Education', location: 'Bhubaneswar', startDate: '', endDate: '', volunteersTotal: 50 });
  const [photo, setPhoto] = useState<File | null>(null);
  const [squad, setSquad] = useState<MissionSquad | null>(null);
  const [squadLoading, setSquadLoading] = useState<number | null>(null);
  const list = rows<MissionRow>(data);

  const toggleSquad = async (missionId: number) => {
    if (squad?.missionId === missionId) {
      setSquad(null);
      return;
    }
    setSquadLoading(missionId);
    setSquad(null);
    try {
      setSquad(await aGet<MissionSquad>(`admin/missions/${missionId}/squad/`));
    } catch (e) {
      notify(errorMessage(e));
    } finally {
      setSquadLoading(null);
    }
  };

  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    await act(
      () => postWithPhoto('admin/missions/', { ...f, description: `${f.title} — a JAAGO community mission.`, status: 'Ongoing', volunteersCurrent: 0 }, photo, 'image'),
      `Mission "${f.title}" is live.`,
    );
    setOpen(false);
    setPhoto(null);
  };

  return (
    <div className="md-subview">
      <Head
        title="Manage Missions & Initiatives"
        sub="Create and close community missions. Members see them at once on the dashboard and the landing page."
        action={
          <button className="btn btn-primary" onClick={() => setOpen(true)}>
            + Create New Mission
          </button>
        }
      />
      <div className="card ad-panel">
        <State loading={loading} error={error} retry={reload} />
        <table className="ad-table">
          <thead>
            <tr>
              <th>Mission Title</th>
              <th>Pillar</th>
              <th>Location</th>
              <th>Volunteers</th>
              <th>Status</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {list.map((m) => (
              <Fragment key={m.id}>
              <tr>
                <td>
                  <strong>{m.title}</strong>
                </td>
                <td>
                  <span className="badge badge-upcoming">{m.pillar}</span>
                </td>
                <td>{m.location}</td>
                <td>
                  {m.volunteersCurrent ?? 0} / {m.volunteersTotal ?? '—'}
                </td>
                <td>
                  <span className={`badge badge-${m.status === 'Ongoing' ? 'live' : 'completed'}`}>{m.status}</span>
                </td>
                <td className="ad-actions">
                  <button className="btn btn-outline btn-sm" onClick={() => void toggleSquad(m.id)} disabled={squadLoading === m.id}>
                    {squadLoading === m.id ? 'Loading…' : squad?.missionId === m.id ? 'Hide squad' : 'View squad'}
                  </button>
                  <button className="btn btn-secondary btn-sm" onClick={() => act(() => aPatch(`admin/missions/${m.id}/`, { status: m.status === 'Ongoing' ? 'Completed' : 'Ongoing' }), 'Status changed.')}>
                    {m.status === 'Ongoing' ? 'Mark completed' : 'Reopen'}
                  </button>
                  <button
                    className="btn btn-danger btn-sm"
                    onClick={() => window.confirm(`Delete "${m.title}"?`) && act(() => aDelete(`admin/missions/${m.id}/`), 'Mission deleted.')}
                  >
                    Delete
                  </button>
                </td>
              </tr>
              {squad?.missionId === m.id && (
                <tr>
                  <td colSpan={6}>
                    <div style={{ padding: '8px 4px' }}>
                      <strong>Squad: {squad.claimedCount} joined · {squad.waitlistedCount} waitlisted</strong>
                      {squad.members.length === 0 ? (
                        <p style={{ color: '#64748b', margin: '8px 0 0' }}>No one has joined this mission yet.</p>
                      ) : (
                        <table className="ad-table" style={{ marginTop: 10 }}>
                          <thead><tr><th>Member</th><th>JAAGO ID</th><th>Role</th><th>Status</th><th>Joined</th></tr></thead>
                          <tbody>{squad.members.map((member) => (
                            <tr key={`${member.email}-${member.status}`}>
                              <td><strong>{member.name}</strong><p style={{ fontSize: 11, color: '#64748b' }}>{member.email}</p></td>
                              <td>{member.jaagoId || '—'}</td>
                              <td>{member.role}</td>
                              <td>{member.status === 'CLAIMED' ? 'Joined' : 'Waitlisted'}</td>
                              <td>{fmtDate(member.joinedAt)}</td>
                            </tr>
                          ))}</tbody>
                        </table>
                      )}
                    </div>
                  </td>
                </tr>
              )}
              </Fragment>
            ))}
            {!loading && list.length === 0 && <Empty cols={6} text="No missions yet — create the first one." />}
          </tbody>
        </table>
      </div>

      {open && (
        <div className="admin-sub-overlay" onClick={() => setOpen(false)}>
          <div className="card md-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="md-card-header">
              <h3 className="md-card-title">🚀 Create New Community Mission</h3>
              <button className="md-freeze__close" onClick={() => setOpen(false)}>
                ✕
              </button>
            </div>
            <form onSubmit={create}>
              <label style={{ fontSize: 13, fontWeight: 600 }}>Mission title</label>
              <input className="la-input" style={{ marginBottom: 12 }} value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} required />
              <label style={{ fontSize: 13, fontWeight: 600 }}>Pillar</label>
              <select className="ad-select" style={{ marginBottom: 12 }} value={f.pillar} onChange={(e) => setF({ ...f, pillar: e.target.value })}>
                {EIGHT_PILLARS.map((p) => (
                  <option key={p}>{p}</option>
                ))}
              </select>
              <label style={{ fontSize: 13, fontWeight: 600 }}>Location</label>
              <input className="la-input" style={{ marginBottom: 12 }} value={f.location} onChange={(e) => setF({ ...f, location: e.target.value })} required />
              <div style={{ display: 'flex', gap: 10, marginBottom: 12 }}>
                <div style={{ flex: 1 }}>
                  <label style={{ fontSize: 13, fontWeight: 600 }}>Starts</label>
                  <input className="la-input" type="date" value={f.startDate} onChange={(e) => setF({ ...f, startDate: e.target.value })} required />
                </div>
                <div style={{ flex: 1 }}>
                  <label style={{ fontSize: 13, fontWeight: 600 }}>Ends</label>
                  <input className="la-input" type="date" value={f.endDate} onChange={(e) => setF({ ...f, endDate: e.target.value })} required />
                </div>
                <div style={{ width: 110 }}>
                  <label style={{ fontSize: 13, fontWeight: 600 }}>Volunteers</label>
                  <input className="la-input" type="number" min={1} value={f.volunteersTotal} onChange={(e) => setF({ ...f, volunteersTotal: Number(e.target.value) })} />
                </div>
              </div>
              <PhotoPicker file={photo} onChange={setPhoto} label="Mission photo (optional)" />
              <button type="submit" className="btn btn-primary" style={{ width: '100%' }}>
                Publish mission
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

/* ───────────────────────────────── Events & posters ───────────────────────────────── */

interface EventRow {
  id: number;
  title: string;
  status: 'LIVE' | 'UPCOMING' | 'COMPLETED';
  image: string | null;
  imageUrl: string;
  date: string;
  startTime: string;
  venue: string;
  category: string;
  volunteersCurrent: number | null;
  volunteersTotal: number | null;
}

export function EventsPanel({ notify }: { notify: Notify }) {
  const { data, loading, error, reload } = useAdminData(() => aGet('admin/events/', { pageSize: 100 }));
  const act = useDo(notify, reload);
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ title: '', description: '', date: '', startTime: '09:00', venue: '', category: 'Education', contact: '', volunteersTotal: 50 });
  const [photo, setPhoto] = useState<File | null>(null);
  const list = rows<EventRow>(data);

  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    await act(
      () => postWithPhoto('admin/events/', { ...f, status: 'UPCOMING', volunteersCurrent: 0, actionLabel: 'Register', actionRoute: '/events' }, photo, 'image'),
      `Event "${f.title}" added.`,
    );
    setOpen(false);
    setPhoto(null);
  };

  return (
    <div className="md-subview">
      <Head
        title="Hero Carousel & Event Manager"
        sub="Events appear on the landing page and the events page. Set one LIVE to pin it first; a completed event cannot go live again."
        action={
          <button className="btn btn-primary" onClick={() => setOpen(true)}>
            <Upload size={14} /> Add event
          </button>
        }
      />
      <State loading={loading} error={error} retry={reload} />
      <div className="ad-poster-grid">
        {list.map((e) => (
          <div key={e.id} className="card ad-poster-card">
            <div className="ad-poster-img-wrap">
              {(e.image || e.imageUrl) && <img src={e.image || e.imageUrl} alt={e.title} className="ad-poster-img" />}
              <span className={`badge badge-${e.status.toLowerCase()} ad-poster-badge`}>{e.status === 'LIVE' ? '🟢 LIVE' : e.status}</span>
            </div>
            <div className="ad-poster-body">
              <strong>{e.title}</strong>
              <p style={{ fontSize: 12, color: '#64748b' }}>
                {e.venue} · {fmtDate(e.date)} · {e.volunteersCurrent ?? 0}/{e.volunteersTotal ?? '—'} volunteers
              </p>
              <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
                <button
                  className={`btn btn-sm ${e.status === 'LIVE' ? 'btn-secondary' : 'btn-success'}`}
                  style={{ flex: 1 }}
                  disabled={e.status === 'LIVE' || e.status === 'COMPLETED'}
                  onClick={() => act(() => aPost(`admin/events/${e.id}/set-live/`), `"${e.title}" is now LIVE on the landing page.`)}
                >
                  {e.status === 'LIVE' ? 'Currently LIVE' : 'Set as LIVE 🟢'}
                </button>
                {e.status !== 'COMPLETED' && (
                  <button className="btn btn-outline btn-sm" onClick={() => act(() => aPatch(`admin/events/${e.id}/`, { status: 'COMPLETED' }), 'Marked completed.')}>
                    Complete
                  </button>
                )}
                <button className="btn btn-danger btn-sm" onClick={() => window.confirm(`Delete "${e.title}"?`) && act(() => aDelete(`admin/events/${e.id}/`), 'Event deleted.')}>
                  Delete
                </button>
              </div>
            </div>
          </div>
        ))}
        {!loading && list.length === 0 && <p style={{ color: '#94a3b8' }}>No events yet.</p>}
      </div>

      {open && (
        <div className="admin-sub-overlay" onClick={() => setOpen(false)}>
          <div className="card md-modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="md-card-header">
              <h3 className="md-card-title">New event</h3>
              <button className="md-freeze__close" onClick={() => setOpen(false)}>
                ✕
              </button>
            </div>
            <form onSubmit={create}>
              <input className="la-input" style={{ marginBottom: 10 }} placeholder="Title" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} required />
              <textarea className="ad-textarea" rows={3} style={{ marginBottom: 10 }} placeholder="Short description" value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} required />
              <div style={{ display: 'flex', gap: 10, marginBottom: 10 }}>
                <input className="la-input" type="date" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} required />
                <input className="la-input" type="time" value={f.startTime} onChange={(e) => setF({ ...f, startTime: e.target.value })} required />
              </div>
              <input className="la-input" style={{ marginBottom: 10 }} placeholder="Venue" value={f.venue} onChange={(e) => setF({ ...f, venue: e.target.value })} required />
              <div style={{ display: 'flex', gap: 10, marginBottom: 10 }}>
                <input className="la-input" placeholder="Category (e.g. Health)" value={f.category} onChange={(e) => setF({ ...f, category: e.target.value })} required />
                <input className="la-input" placeholder="Contact number" value={f.contact} onChange={(e) => setF({ ...f, contact: e.target.value })} />
                <input className="la-input" type="number" min={1} style={{ width: 110 }} value={f.volunteersTotal} onChange={(e) => setF({ ...f, volunteersTotal: Number(e.target.value) })} />
              </div>
              <PhotoPicker file={photo} onChange={setPhoto} label="Poster image (optional)" />
              <button className="btn btn-primary" style={{ width: '100%' }}>
                Add event
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

/* ───────────────────────────────── Members ───────────────────────────────── */

interface MemberRow {
  id: number;
  jaagoId: string;
  name: string;
  email: string;
  type: string;
  semester: number;
  college: string;
  area: string;
  active: boolean;
  isLeader: boolean;
}
interface MemberSummary {
  badge: { name: string; semester: number };
  eventsAttended: number;
  verifiedHours: number;
  voices: string;
}

export function MembersPanel({ notify }: { notify: Notify }) {
  const [q, setQ] = useState('');
  const { data, loading, error, reload } = useAdminData(async () => {
    const page = await aGet<{ results: MemberRow[] }>('admin/members/', { q: q.trim(), pageSize: 50 });
    const members = page.results ?? [];
    let summary: Record<string, MemberSummary> = {};
    if (members.length) {
      try {
        const r = await aGet<{ members: Record<string, MemberSummary> }>('admin/members/summary/', { ids: members.slice(0, 100).map((m) => m.jaagoId).join(',') });
        summary = r.members ?? {};
      } catch {
        /* the table still shows without the extra columns */
      }
    }
    return { members, summary };
  }, [q]);
  const act = useDo(notify, reload);
  const members = data?.members ?? [];

  return (
    <div className="md-subview">
      <Head
        title="Members & Volunteers Directory"
        sub="Semester badges, QR-verified events and hours, and Jaago Voices access. There is no JAAGO score."
        action={
          <div className="topbar-search" style={{ maxWidth: 260 }}>
            <Search size={15} color="#94a3b8" />
            <input placeholder="Search name, email, ID…" value={q} onChange={(e) => setQ(e.target.value)} />
          </div>
        }
      />
      <div className="card ad-panel">
        <State loading={loading} error={error} retry={reload} />
        <table className="ad-table">
          <thead>
            <tr>
              <th>Member</th>
              <th>Type & organisation</th>
              <th>Semester badge</th>
              <th>Events attended</th>
              <th>Verified hours</th>
              <th>Voices</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {members.map((m) => {
              const s = data?.summary[m.jaagoId];
              return (
                <tr key={m.id} style={m.active ? undefined : { opacity: 0.55 }}>
                  <td>
                    <strong>{m.name}</strong>
                    <p style={{ fontSize: 11, color: '#64748b' }}>
                      {m.jaagoId} · {m.email}
                    </p>
                  </td>
                  <td>
                    {m.type} · {m.college || m.area || '—'}
                  </td>
                  <td>{s ? `${s.badge.name} · sem ${s.badge.semester}` : `sem ${m.semester}`}</td>
                  <td>
                    <strong>{s?.eventsAttended ?? '—'}</strong>
                  </td>
                  <td>{s ? `${s.verifiedHours} hrs` : '—'}</td>
                  <td>
                    <span className={`ap-status${s?.voices === 'trusted' ? ' is-on' : ''}`}>{s?.voices ?? '—'}</span>
                  </td>
                  <td className="ad-actions">
                    {m.active ? (
                      <button className="btn btn-outline btn-sm" onClick={() => window.confirm(`Disable ${m.name}? They will be signed out.`) && act(() => aPost(`admin/members/${m.id}/disable/`), `${m.name} disabled.`)}>
                        Disable
                      </button>
                    ) : (
                      <button className="btn btn-success btn-sm" onClick={() => act(() => aPost(`admin/members/${m.id}/enable/`), `${m.name} enabled.`)}>
                        Enable
                      </button>
                    )}
                  </td>
                </tr>
              );
            })}
            {!loading && members.length === 0 && <Empty cols={7} text="No members match." />}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/* ───────────────────────────────── Verification queue ───────────────────────────────── */

interface QueueRow {
  id: number;
  type: string;
  title: string;
  details: string;
  submittedBy: string;
  memberId: string;
  submittedOn: string;
  hours: number;
}

export function VerifyPanel({ notify, onChange }: { notify: Notify; onChange?: () => void }) {
  const { data, loading, error, reload } = useAdminData(() => aGet('admin/verification/', { status: 'PENDING', limit: 100 }));
  const refresh = () => {
    reload();
    onChange?.();
  };
  const act = useDo(notify, refresh);
  const list = rows<QueueRow>(data);

  return (
    <div className="md-subview">
      <Head
        title="Central Verification Queue"
        sub="Hours, donations and photo proofs that are waiting for a decision. QR check-ins are verified on the spot and never appear here."
        action={
          <button
            className="btn btn-success btn-sm"
            disabled={!list.length}
            onClick={() => act(() => aPost('admin/verification/batch/', { ids: list.slice(0, 100).map((r) => r.id), action: 'approve' }), `Approved ${Math.min(list.length, 100)} submissions.`)}
          >
            Approve all pending ({list.length})
          </button>
        }
      />
      <div className="card ad-panel">
        <State loading={loading} error={error} retry={reload} />
        <table className="ad-table">
          <thead>
            <tr>
              <th>Type</th>
              <th>Member</th>
              <th>Details & claim</th>
              <th>Submitted</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody>
            {list.map((a) => (
              <tr key={a.id}>
                <td>
                  <span className="badge badge-upcoming">{a.type}</span>
                </td>
                <td>
                  <strong>{a.submittedBy}</strong>
                  <p style={{ fontSize: 11, color: '#64748b' }}>{a.memberId}</p>
                </td>
                <td>
                  <strong>{a.title}</strong>
                  <p style={{ fontSize: 12, color: '#64748b' }}>{a.details}</p>
                </td>
                <td>{fmtDate(a.submittedOn)}</td>
                <td className="ad-actions">
                  <button className="btn btn-success btn-sm" onClick={() => act(() => aPost(`admin/verification/${a.id}/approve/`), 'Approved — it now counts on the member’s profile.')}>
                    ✓ Approve
                  </button>
                  <button
                    className="btn btn-danger btn-sm"
                    onClick={() => {
                      const note = window.prompt('Reason for rejecting (shown to the member):', '');
                      if (note !== null) void act(() => aPost(`admin/verification/${a.id}/reject/`, { note }), 'Rejected.');
                    }}
                  >
                    ✗ Reject
                  </button>
                </td>
              </tr>
            ))}
            {!loading && list.length === 0 && <Empty cols={5} text="🎉 Queue clear! Nothing is waiting for verification." />}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/* ───────────────────────────────── SOS ───────────────────────────────── */

interface SosRow {
  id: number;
  active: boolean;
  type: string;
  message: string;
  location: string;
  respondedCount: number;
}

export function SosPanel({ notify, onChange }: { notify: Notify; onChange?: () => void }) {
  const { data, loading, error, reload } = useAdminData(async () => {
    const list = rows<SosRow>(await aGet('admin/sos/', { pageSize: 20 }));
    const active = list.find((s) => s.active) ?? null;
    const responders = active ? rows<{ id: number; name: string; bloodGroup: string | null; respondedAt: string }>(await aGet(`admin/sos/${active.id}/responders/`)) : [];
    return { list, active, responders };
  });
  const refresh = () => {
    reload();
    onChange?.();
  };
  const act = useDo(notify, refresh);
  const [type, setType] = useState('Blood Emergency');
  const [location, setLocation] = useState('SUM Hospital, Bhubaneswar');
  const [msg, setMsg] = useState('Urgent blood O- required at SUM Hospital, Bhubaneswar');
  const active = data?.active ?? null;

  return (
    <div className="md-subview">
      <div className="card md-sos-station">
        <div className="md-sos-header">
          <ShieldAlert size={36} color="#ef4444" />
          <div>
            <h2 style={{ color: '#ef4444' }}>JAAGO Emergency Beacon Dispatch Center</h2>
            <p>One alert is active at a time. It shows on the landing page strip at once; members tap “Respond to SOS” to confirm they are ready.</p>
          </div>
        </div>
        <State loading={loading} error={error} retry={reload} />
        <div className="ad-two-col">
          <div>
            <div className="ad-sos-toggle" style={{ marginBottom: 16 }}>
              <span style={{ fontSize: 16, fontWeight: 700 }}>Universal SOS Beacon:</span>
              <span style={{ color: active ? '#22c55e' : '#94a3b8', fontWeight: 700 }}>{active ? 'ACTIVE BROADCAST' : 'STANDBY'}</span>
            </div>
            {active && (
              <p style={{ marginBottom: 12 }}>
                <strong>{active.type}</strong> — {active.message}
              </p>
            )}
            <label style={{ fontSize: 13, fontWeight: 600, display: 'block', marginBottom: 6 }}>Emergency category</label>
            <select className="ad-select" value={type} onChange={(e) => setType(e.target.value)}>
              <option>Blood Emergency</option>
              <option>Disaster Relief</option>
              <option>Medical Shortage Support</option>
              <option>Campus Urgent Mobilization</option>
            </select>
            <label style={{ fontSize: 13, fontWeight: 600, display: 'block', margin: '12px 0 6px' }}>Location</label>
            <input className="la-input" value={location} onChange={(e) => setLocation(e.target.value)} />
            <label style={{ fontSize: 13, fontWeight: 600, display: 'block', margin: '12px 0 6px' }}>Broadcast message</label>
            <textarea className="ad-textarea" rows={4} value={msg} onChange={(e) => setMsg(e.target.value)} />
            <div style={{ display: 'flex', gap: 10, marginTop: 16 }}>
              <button className="btn btn-danger btn-lg" style={{ flex: 1 }} disabled={msg.trim().length < 3} onClick={() => act(() => aPost('admin/sos/broadcast/', { type, message: msg, location }), '🚨 Emergency beacon is live on the landing page.')}>
                ⚡ Transmit live beacon
              </button>
              {active && (
                <button className="btn btn-outline btn-lg" onClick={() => act(() => aPost(`admin/sos/${active.id}/deactivate/`), 'SOS resolved and turned off.')}>
                  Resolve & turn off
                </button>
              )}
            </div>
          </div>

          <div className="card ad-panel" style={{ background: '#f8fafc' }}>
            <h3 className="md-card-title">Live responder tracking</h3>
            <div style={{ margin: '16px 0' }}>
              <span style={{ fontSize: 32, fontWeight: 800, color: '#ef4444' }}>{active?.respondedCount ?? 0}</span>
              <span style={{ fontSize: 14, color: '#64748b', display: 'block' }}>Members confirmed ready to respond</span>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {(data?.responders ?? []).map((r) => (
                <div key={r.id} className="md-donation-history-item">
                  <div>
                    <strong>{r.name}</strong>
                    <p style={{ fontSize: 11, color: '#64748b' }}>
                      {r.bloodGroup ? `Blood group: ${r.bloodGroup} · ` : ''}
                      {new Date(r.respondedAt).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}
                    </p>
                  </div>
                  <span className="badge badge-approved">Confirmed</span>
                </div>
              ))}
              {!active && <p style={{ color: '#94a3b8' }}>No active alert.</p>}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ───────────────────────────────── Donations ───────────────────────────────── */

interface DonationRow {
  id: number;
  contributionId: number;
  donor: string;
  donorId: string;
  categoryLabel: string;
  quantity: number;
  description: string;
  dropPoint: string;
  date: string;
  status: 'Pending' | 'Verified' | 'Rejected';
}

export function DonationsPanel({ notify, onChange }: { notify: Notify; onChange?: () => void }) {
  const { data, loading, error, reload } = useAdminData(() => aGet<{ results: DonationRow[]; totals: { itemsVerified: number; itemsPending: number; waiting: number } }>('admin/donations/', { limit: 100 }));
  const refresh = () => {
    reload();
    onChange?.();
  };
  const act = useDo(notify, refresh);
  const list = data?.results ?? [];
  const t = data?.totals;

  return (
    <div className="md-subview">
      <Head
        title="Donations & Inventory Management"
        sub={t ? `${t.itemsVerified} items verified · ${t.itemsPending} waiting (${t.waiting} donations)` : 'Items received at the campus desks.'}
      />
      <div className="card ad-panel">
        <State loading={loading} error={error} retry={reload} />
        <table className="ad-table">
          <thead>
            <tr>
              <th>Donor</th>
              <th>Item</th>
              <th>Quantity</th>
              <th>Drop-off point</th>
              <th>Date</th>
              <th>Status</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody>
            {list.map((d) => (
              <tr key={d.id}>
                <td>
                  <strong>{d.donor}</strong>
                  <p style={{ fontSize: 11, color: '#64748b' }}>{d.donorId}</p>
                </td>
                <td>
                  <span className="badge badge-upcoming">{d.categoryLabel}</span>
                  {d.description && <p style={{ fontSize: 11, color: '#64748b' }}>{d.description}</p>}
                </td>
                <td>
                  <strong>{d.quantity} units</strong>
                </td>
                <td>{d.dropPoint}</td>
                <td>{fmtDate(d.date)}</td>
                <td>
                  <span className={`badge badge-${d.status === 'Verified' ? 'approved' : d.status === 'Pending' ? 'pending' : 'rejected'}`}>{d.status}</span>
                </td>
                <td className="ad-actions">
                  {d.status === 'Pending' && (
                    <>
                      <button className="btn btn-success btn-sm" onClick={() => act(() => aPost(`admin/verification/${d.contributionId}/approve/`), `Donation by ${d.donor} verified.`)}>
                        Verify
                      </button>
                      <button className="btn btn-danger btn-sm" onClick={() => act(() => aPost(`admin/verification/${d.contributionId}/reject/`, { note: 'Not accepted at the desk' }), 'Rejected.')}>
                        Reject
                      </button>
                    </>
                  )}
                </td>
              </tr>
            ))}
            {!loading && list.length === 0 && <Empty cols={7} text="No donations registered yet." />}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/* ───────────────────────────────── Voices report queue ───────────────────────────────── */

interface ReportRow {
  type: 'post' | 'reply';
  id: number;
  author: string;
  authorName: string;
  vouchedBy: string | null;
  vouchedByName: string | null;
  content: string;
  flagReason: string;
  reports: number;
  held: boolean;
}

export function ReportsPanel({ notify, onChange }: { notify: Notify; onChange?: () => void }) {
  const { data, loading, error, reload } = useAdminData(() => aGet('admin/moderation/', { limit: 100 }));
  const refresh = () => {
    reload();
    onChange?.();
  };
  const act = useDo(notify, refresh);
  const list = rows<ReportRow>(data);

  return (
    <div className="md-subview">
      <Head
        title="Jaago Voices report queue"
        sub="Reported posts and replies, most-reported first. Each row shows who vouched for the author, so the voucher can be contacted if the author is found guilty. Three reports hide a post for review."
      />
      <div className="card ad-panel">
        <State loading={loading} error={error} retry={reload} />
        <table className="ad-table">
          <thead>
            <tr>
              <th>Reports</th>
              <th>Type</th>
              <th>Author · vouched by</th>
              <th>Content</th>
              <th>Reason</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {list.map((f) => (
              <tr key={`${f.type}-${f.id}`}>
                <td>
                  <strong>🚩 {f.reports}</strong>
                  {f.held && <small style={{ display: 'block' }}>hidden</small>}
                </td>
                <td>{f.type === 'post' ? 'Post' : 'Reply'}</td>
                <td>
                  <strong>{f.authorName}</strong> <small>({f.author})</small>
                  <br />
                  <small>vouched by {f.vouchedByName ?? 'no one'}</small>
                </td>
                <td>
                  <em>“{f.content}”</em>
                </td>
                <td>
                  <span className="badge badge-rejected">{f.flagReason || '—'}</span>
                </td>
                <td className="ad-actions">
                  <button className="btn btn-outline btn-sm" onClick={() => act(() => aPost(`admin/moderation/${f.type}/${f.id}/keep/`), 'Kept — the item stays live and its reports are cleared.')}>
                    Keep
                  </button>
                  <button
                    className="btn btn-danger btn-sm"
                    onClick={() => {
                      const note = window.prompt(`Remove this ${f.type} and mute ${f.authorName}? Add a note (optional):`, '');
                      if (note !== null) void act(() => aPost(`admin/moderation/${f.type}/${f.id}/remove/`, { note }), `Removed. ${f.authorName} is muted and their voucher is flagged.`);
                    }}
                  >
                    Remove & Mute
                  </button>
                </td>
              </tr>
            ))}
            {!loading && list.length === 0 && <Empty cols={6} text="✅ No reports waiting. The community feed is clean." />}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/* ───────────────────────────────── Poster requests ───────────────────────────────── */

interface PosterRow {
  id: number;
  headline: string;
  description: string;
  venue: string;
  date: string | null;
  buttonLabel: string;
  image: string;
  submittedBy: string;
  createdAt: string;
  status: string;
}

export function PostersPanel({ notify, onChange }: { notify: Notify; onChange?: () => void }) {
  const [status, setStatus] = useState<'PENDING' | 'APPROVED' | 'REJECTED'>('PENDING');
  const { data, loading, error, reload } = useAdminData(() => aGet('posters/admin/', { status }), [status]);
  const refresh = () => {
    reload();
    onChange?.();
  };
  const act = useDo(notify, refresh);
  const list = rows<PosterRow>(data);

  return (
    <div className="md-subview">
      <Head title="Poster requests from the event team" sub="Approving a request publishes it as an event on the hero carousel and the events page." />
      <div style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
        {(['PENDING', 'APPROVED', 'REJECTED'] as const).map((s) => (
          <button key={s} className={`btn btn-sm ${status === s ? 'btn-primary' : 'btn-outline'}`} onClick={() => setStatus(s)}>
            {s[0] + s.slice(1).toLowerCase()}
          </button>
        ))}
      </div>
      <div className="card ad-panel">
        <State loading={loading} error={error} retry={reload} />
        <table className="ad-table">
          <thead>
            <tr>
              <th>Poster</th>
              <th>Submitted by</th>
              <th>Venue / date</th>
              <th>Submitted</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {list.map((r) => (
              <tr key={r.id}>
                <td style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
                  {r.image && <img src={r.image} alt="" style={{ width: 54, height: 54, objectFit: 'cover', borderRadius: 8 }} />}
                  <div>
                    <strong>{r.headline}</strong>
                    <p style={{ fontSize: 11, color: '#64748b' }}>button “{r.buttonLabel}”</p>
                  </div>
                </td>
                <td>{r.submittedBy}</td>
                <td>
                  {r.venue || 'Venue TBA'} · {fmtDate(r.date)}
                </td>
                <td>{fmtDate(r.createdAt)}</td>
                <td className="ad-actions">
                  {r.status === 'PENDING' ? (
                    <>
                      <button className="btn btn-success btn-sm" onClick={() => act(() => aPost(`posters/admin/${r.id}/approve/`), `Approved “${r.headline}” — it is on the hero now.`)}>
                        ✓ Approve
                      </button>
                      <button
                        className="btn btn-danger btn-sm"
                        onClick={() => {
                          const reason = window.prompt('Reason for rejecting (the event team sees this):', '');
                          if (reason) void act(() => aPost(`posters/admin/${r.id}/reject/`, { reason }), 'Rejected.');
                        }}
                      >
                        ✗ Reject
                      </button>
                    </>
                  ) : (
                    <span style={{ fontSize: 12 }}>{r.status === 'APPROVED' ? 'Published' : 'Rejected'}</span>
                  )}
                </td>
              </tr>
            ))}
            {!loading && list.length === 0 && <Empty cols={5} text="No requests here." />}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/* ───────────────────────────────── Honour wall ───────────────────────────────── */

interface LegendRow {
  id: number;
  name: string;
  org: string;
  hours: number;
  missions: number;
  quote: string;
  cohort: string;
  avatar: string | null;
  avatarUrl: string;
}

export function HonourPanel({ notify }: { notify: Notify }) {
  const { data, loading, error, reload } = useAdminData(() => aGet('admin/legends/', { pageSize: 100 }));
  const act = useDo(notify, reload);
  const list = rows<LegendRow>(data);
  const [f, setF] = useState({ name: '', org: '', hours: 0, missions: 0, quote: '' });
  const [photo, setPhoto] = useState<File | null>(null);
  const [year, setYear] = useState('');

  return (
    <div className="md-subview">
      <Head
        title="Honour wall & annual reset"
        sub="Legends of the Year are shown on the landing page and /legends. There is no score or ranking. An annual reset moves this year’s legends to the all-time wall and starts a new, empty year."
        action={
          <div style={{ display: 'flex', gap: 8 }}>
            <input className="la-input" style={{ width: 110 }} placeholder="2027-28" value={year} onChange={(e) => setYear(e.target.value)} />
            <button
              className="btn btn-outline"
              disabled={!year}
              onClick={() => window.confirm(`Start the ${year} year? This year's legends move to the all-time wall.`) && act(() => aPost('admin/legends/annual-reset/', { newYear: year }), `New year ${year} started.`)}
            >
              <RefreshCw size={14} /> Annual reset
            </button>
          </div>
        }
      />
      <div className="ad-two-col">
        <div className="card ad-panel">
          <h3 className="md-card-title">Legends</h3>
          <State loading={loading} error={error} retry={reload} />
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12, marginTop: 12 }}>
            {list.map((l) => (
              <div key={l.id} className="md-donation-history-item">
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  {(l.avatar || l.avatarUrl) && <img src={l.avatar || l.avatarUrl} alt="" style={{ width: 36, height: 36, borderRadius: '50%', objectFit: 'cover' }} />}
                  <div>
                    <strong>{l.name}</strong>
                    <p style={{ fontSize: 11, color: '#64748b' }}>
                      {l.org} · {l.hours} verified hrs · {l.cohort || 'this year'}
                    </p>
                  </div>
                </div>
                <button className="btn btn-danger btn-sm" onClick={() => window.confirm(`Remove ${l.name} from the wall?`) && act(() => aDelete(`admin/legends/${l.id}/`), 'Removed.')}>
                  Remove
                </button>
              </div>
            ))}
            {!loading && list.length === 0 && <p style={{ color: '#94a3b8' }}>No legends yet.</p>}
          </div>
        </div>
        <form
          className="card ad-panel"
          onSubmit={async (e) => {
            e.preventDefault();
            await act(() => postWithPhoto('admin/legends/', { ...f }, photo, 'avatar'), `${f.name} added to the honour wall.`);
            setF({ name: '', org: '', hours: 0, missions: 0, quote: '' });
            setPhoto(null);
          }}
        >
          <h3 className="md-card-title">Add a legend</h3>
          <input className="la-input" style={{ margin: '10px 0' }} placeholder="Name" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} required />
          <input className="la-input" style={{ marginBottom: 10 }} placeholder="Role / organisation" value={f.org} onChange={(e) => setF({ ...f, org: e.target.value })} required />
          <div style={{ display: 'flex', gap: 10, marginBottom: 10 }}>
            <input className="la-input" type="number" min={0} placeholder="Hours" value={f.hours} onChange={(e) => setF({ ...f, hours: Number(e.target.value) })} />
            <input className="la-input" type="number" min={0} placeholder="Missions" value={f.missions} onChange={(e) => setF({ ...f, missions: Number(e.target.value) })} />
          </div>
          <textarea className="ad-textarea" rows={3} style={{ marginBottom: 10 }} placeholder="Quote" value={f.quote} onChange={(e) => setF({ ...f, quote: e.target.value })} />
          <PhotoPicker file={photo} onChange={setPhoto} label="Photo (optional)" />
          <button className="btn btn-primary" style={{ width: '100%' }}>
            Add to the wall
          </button>
        </form>
      </div>
    </div>
  );
}

/* ───────────────────────────────── Analytics ───────────────────────────────── */

const PALETTE = ['#2563eb', '#16a34a', '#ea580c', '#7c3aed', '#0891b2', '#db2777', '#ca8a04', '#64748b'];

export function AnalyticsPanel() {
  const { data, loading, error, reload } = useAdminData(() =>
    aGet<{ pillarEngagement: { name: string; value: number }[]; pillarHours: { pillar: string; hours: number }[]; topRoutes: { name: string; views: number }[]; windowDays: number }>('admin/analytics/'),
  );
  const engagement = data?.pillarEngagement ?? [];
  const total = engagement.reduce((s, e) => s + e.value, 0) || 1;
  return (
    <div className="md-subview">
      <Head title="Platform Analytics" sub={`Verified activity by pillar and the most visited pages over the last ${data?.windowDays ?? 30} days.`} />
      <State loading={loading} error={error} retry={reload} />
      <div className="ad-two-col">
        <div className="card ad-panel">
          <h3 className="md-card-title">Pillar engagement (verified activities)</h3>
          <div className="ad-treemap" style={{ marginTop: 12 }}>
            {engagement.map((item, i) => (
              <div key={item.name} className="ad-treemap-cell" style={{ background: PALETTE[i % PALETTE.length], flexGrow: Math.max(0.2, item.value / total) * 8 }}>
                <span className="ad-treemap-name">{item.name}</span>
                <span className="ad-treemap-val">{item.value.toLocaleString()}</span>
              </div>
            ))}
          </div>
          <h3 className="md-card-title" style={{ marginTop: 20 }}>Verified hours by pillar</h3>
          <ul style={{ listStyle: 'none', padding: 0, marginTop: 8 }}>
            {(data?.pillarHours ?? []).map((p) => (
              <li key={p.pillar} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, padding: '3px 0' }}>
                <span>{p.pillar}</span>
                <b>{p.hours.toLocaleString()}</b>
              </li>
            ))}
          </ul>
        </div>
        <div className="card ad-panel">
          <h3 className="md-card-title">Most visited pages</h3>
          {(data?.topRoutes ?? []).length === 0 ? (
            <p style={{ color: '#94a3b8', marginTop: 12 }}>No visits counted yet.</p>
          ) : (
            <ResponsiveContainer width="100%" height={280}>
              <BarChart data={data?.topRoutes} layout="vertical">
                <XAxis type="number" hide />
                <YAxis type="category" dataKey="name" tick={{ fontSize: 11 }} width={130} />
                <Bar dataKey="views" radius={[0, 4, 4, 0]}>
                  {(data?.topRoutes ?? []).map((_, i) => (
                    <Cell key={i} fill="#2563eb" />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>
      </div>
    </div>
  );
}

/* ───────────────────────────────── Settings ───────────────────────────────── */

interface SettingsRow {
  examFreezeActive: boolean;
  examFreezeResumeDate: string | null;
  legendsYear: string;
}

export function SettingsPanel({ notify }: { notify: Notify }) {
  const { data, loading, error, reload } = useAdminData(() => aGet<SettingsRow>('admin/settings/'));
  const [active, setActive] = useState<boolean | null>(null);
  const [date, setDate] = useState<string | null>(null);
  const cur = { active: active ?? data?.examFreezeActive ?? false, date: date ?? data?.examFreezeResumeDate ?? '' };

  const save = async () => {
    try {
      await aPut('admin/settings/', { examFreezeActive: cur.active, examFreezeResumeDate: cur.date || null });
      notify('Platform settings saved.');
      setActive(null);
      setDate(null);
      reload();
    } catch (e) {
      notify(errorMessage(e));
    }
  };

  return (
    <div className="md-subview">
      <Head title="Platform Settings & Policy Controls" sub="Exam-season freeze and the current honour-wall year." />
      <div className="card ad-panel" style={{ maxWidth: 600 }}>
        <State loading={loading} error={error} retry={reload} />
        <h3 className="md-card-title">📚 Exam season freeze</h3>
        <p style={{ fontSize: 13, color: '#64748b', marginBottom: 16 }}>Freezes volunteer streaks across campus during semester examinations so students are not penalised.</p>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 16 }}>
          <span>Freeze active:</span>
          <label className="ad-switch">
            <input type="checkbox" checked={cur.active} onChange={() => setActive(!cur.active)} />
            <span className="ad-slider"></span>
          </label>
          <strong>{cur.active ? 'ACTIVE (streaks protected)' : 'OFF'}</strong>
        </div>
        <label style={{ fontSize: 13, fontWeight: 600, display: 'block', marginBottom: 6 }}>Scheduled resume date</label>
        <input type="date" className="la-input" style={{ marginBottom: 20 }} value={cur.date ?? ''} onChange={(e) => setDate(e.target.value)} />
        <p style={{ fontSize: 12, color: '#64748b', marginBottom: 16 }}>Honour-wall year: {data?.legendsYear || 'current academic year'}</p>
        <button className="btn btn-primary" onClick={() => void save()}>
          Save settings
        </button>
      </div>
      <AccountEmail notify={notify} />
    </div>
  );
}

/* ───────────────────────────────── Polls & official updates ───────────────────────────────── */

interface PollRow {
  id: number;
  question: string;
  status: 'LIVE' | 'ENDED';
  totalVotes: number;
  options: { id: number; label: string; votes: number }[];
}
interface UpdateRow {
  id: number;
  title: string;
  body: string;
  date: string;
  isActive: boolean;
}

export function VoicesToolsPanel({ notify }: { notify: Notify }) {
  const polls = useAdminData(() => aGet('community/polls/', { limit: 50 }));
  const updates = useAdminData(() => aGet('admin/updates/', { limit: 50 }));
  const doPoll = useDo(notify, polls.reload);
  const doUpdate = useDo(notify, updates.reload);
  const [question, setQuestion] = useState('');
  const [opts, setOpts] = useState(['', '']);
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const pollList = rows<PollRow>(polls.data);
  const updateList = rows<UpdateRow>(updates.data);

  return (
    <div className="md-subview">
      <Head title="Polls & official updates" sub="Polls appear in Jaago Voices (members vote once each). Official updates show in the Voices banner and the member Live Wire." />
      <div className="ad-two-col">
        <div className="card ad-panel">
          <h3 className="md-card-title">Community polls</h3>
          <State loading={polls.loading} error={polls.error} retry={polls.reload} />
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10, margin: '12px 0' }}>
            {pollList.map((p) => (
              <div key={p.id} className="md-donation-history-item" style={{ alignItems: 'flex-start' }}>
                <div>
                  <strong>{p.question}</strong>
                  <p style={{ fontSize: 11, color: '#64748b' }}>
                    {p.options.map((o) => `${o.label}: ${o.votes}`).join(' · ')} · {p.totalVotes} votes
                  </p>
                </div>
                {p.status === 'LIVE' ? (
                  <button className="btn btn-outline btn-sm" onClick={() => doPoll(() => aPost(`admin/polls/${p.id}/end/`), 'Poll ended — results stay visible.')}>
                    End poll
                  </button>
                ) : (
                  <span className="badge badge-completed">Ended</span>
                )}
              </div>
            ))}
            {!polls.loading && pollList.length === 0 && <p style={{ color: '#94a3b8' }}>No polls yet.</p>}
          </div>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await doPoll(() => aPost('admin/polls/', { question, options: opts.filter((o) => o.trim()).map((label) => ({ label })) }), 'Poll published.');
              setQuestion('');
              setOpts(['', '']);
            }}
          >
            <input className="la-input" style={{ marginBottom: 8 }} placeholder="Question" value={question} onChange={(e) => setQuestion(e.target.value)} required minLength={5} />
            {opts.map((o, i) => (
              <input key={i} className="la-input" style={{ marginBottom: 8 }} placeholder={`Option ${i + 1}`} value={o} onChange={(e) => setOpts(opts.map((x, j) => (j === i ? e.target.value : x)))} />
            ))}
            <div style={{ display: 'flex', gap: 8 }}>
              <button type="button" className="btn btn-outline btn-sm" disabled={opts.length >= 6} onClick={() => setOpts([...opts, ''])}>
                + Option
              </button>
              <button className="btn btn-primary btn-sm" disabled={opts.filter((o) => o.trim()).length < 2}>
                Publish poll
              </button>
            </div>
          </form>
        </div>

        <div className="card ad-panel">
          <h3 className="md-card-title">Official updates</h3>
          <State loading={updates.loading} error={updates.error} retry={updates.reload} />
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10, margin: '12px 0' }}>
            {updateList.map((u) => (
              <div key={u.id} className="md-donation-history-item" style={{ alignItems: 'flex-start' }}>
                <div>
                  <strong>{u.title}</strong>
                  <p style={{ fontSize: 12, color: '#64748b' }}>{u.body}</p>
                  <small>{fmtDate(u.date)}{u.isActive ? '' : ' · hidden'}</small>
                </div>
                <div className="ad-actions">
                  <button className="btn btn-outline btn-sm" onClick={() => doUpdate(() => aPatch(`admin/updates/${u.id}/`, { isActive: !u.isActive }), u.isActive ? 'Hidden.' : 'Published.')}>
                    {u.isActive ? 'Hide' : 'Show'}
                  </button>
                  <button className="btn btn-danger btn-sm" onClick={() => window.confirm('Delete this update?') && doUpdate(() => aDelete(`admin/updates/${u.id}/`), 'Deleted.')}>
                    Delete
                  </button>
                </div>
              </div>
            ))}
            {!updates.loading && updateList.length === 0 && <p style={{ color: '#94a3b8' }}>No updates yet.</p>}
          </div>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await doUpdate(() => aPost('admin/updates/', { title, body }), 'Update published.');
              setTitle('');
              setBody('');
            }}
          >
            <input className="la-input" style={{ marginBottom: 8 }} placeholder="Title" value={title} onChange={(e) => setTitle(e.target.value)} required minLength={3} />
            <textarea className="ad-textarea" rows={3} style={{ marginBottom: 8 }} placeholder="Message (max 400 characters)" maxLength={400} value={body} onChange={(e) => setBody(e.target.value)} required minLength={3} />
            <button className="btn btn-primary btn-sm">Publish update</button>
          </form>
        </div>
      </div>
    </div>
  );
}
