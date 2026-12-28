// SOA JAAGO — Local admin workspace (admin portal).
// A local admin belongs to ONE team:
//   • attendance → scans member profile QR codes at events
//   • events     → updates hero posters + their landing details (sent to the main admin for approval)
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Camera, Image, Settings, Upload, History, X, Home, ListChecks, CalendarDays, ScanLine, ArrowRight, Clock, MapPin, ImageUp, BookOpen, Plus, Trash2,
} from 'lucide-react';
import AdminShell, { AdminCard } from '../admin/AdminShell';
import type { NavGroup, AdminNotice } from '../admin/AdminShell';
import AttendanceScanner from '../admin/AttendanceScanner';
import AccountEmail from '../admin/AccountEmail';
import LearningContentManager from '../admin/LearningContentManager';
import { getAdminSession, endAdminSession, TEAM_LABEL } from '../admin/adminAuth';
import { adminApi, adminSignOut, aGet, errorMessage, rows, useAdminData } from '../admin/adminApi';
import { publicEvents } from '../admin/publicEvents';
import type { EventItem } from '../data/mockData';
import '../components/layout/dashboardShared.css';
import '../admin/adminHome.css';
import './LocalAdminDashboard.css';

const MAX_BYTES = 5 * 1024 * 1024;

/** A poster request as the lists show it. */
interface ApprovalRequest {
  id: string;
  title: string;
  details: string;
  submittedBy: string;
  submittedOn: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  eventVenue?: string;
  eventDate?: string;
  rejectReason?: string;
}

/** One custom registration question being drafted for the "New poster update" form. */
interface RegFieldDraft {
  label: string;
  type: 'text' | 'number' | 'choice' | 'email' | 'phone';
  required: boolean;
  choices: string; // comma-separated, only used when type === 'choice'
}

interface PosterRow {
  id: number;
  headline: string;
  venue: string;
  date: string | null;
  time: string | null;
  buttonLabel: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED';
  createdAt: string;
  rejectReason: string;
}

const fmt = (iso?: string | null) => (iso ? new Date(iso).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : '');

export default function LocalAdminDashboard() {
  const navigate = useNavigate();
  const session = getAdminSession();
  const team = session?.team ?? 'attendance';
  const [activeKey, setActiveKey] = useState('today');
  const eventsData = useAdminData(() => publicEvents());
  const events: EventItem[] = eventsData.data ?? [];
  const liveEvent = events.find((e) => e.status === 'LIVE') ?? events.find((e) => e.status === 'UPCOMING') ?? null;
  const today = useAdminData(() => aGet<{ total: number; results: { jaagoId: string; name: string; at: string; manual: boolean }[] }>('attendance/today/', { limit: 100 }), [activeKey]);
  const checkins = today.data?.results ?? [];
  const checkedToday = today.data?.total ?? 0;
  const posters = useAdminData(() => (team === 'events' ? aGet('posters/mine/', { pageSize: 50 }) : Promise.resolve(null)), [activeKey]);

  const requestsList: ApprovalRequest[] = rows<PosterRow>(posters.data).map((p) => ({
    id: String(p.id),
    title: p.headline,
    details: `${p.venue || 'Venue TBA'} · button “${p.buttonLabel}”`,
    submittedBy: session?.name ?? 'Event team',
    submittedOn: fmt(p.createdAt),
    status: p.status,
    eventVenue: p.venue || 'Venue TBA',
    eventDate: [fmt(p.date), p.time].filter(Boolean).join(' · ') || 'Date TBA',
    rejectReason: p.rejectReason,
  }));

  // Hero poster form (event team)
  const [file, setFile] = useState<{ name: string; url: string; blob: File } | null>(null);
  const [fileErr, setFileErr] = useState('');
  const [title, setTitle] = useState('');
  const [desc, setDesc] = useState('');
  const [date, setDate] = useState('');
  const [time, setTime] = useState('');
  const [venue, setVenue] = useState('');
  const [contact, setContact] = useState('');
  const [cta, setCta] = useState('Register');
  const [regFields, setRegFields] = useState<RegFieldDraft[]>([]);
  const [sentMsg, setSentMsg] = useState('');
  // short confirmation for the learning-content editor
  const [toast, setToast] = useState('');
  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(''), 3600);
    return () => window.clearTimeout(t);
  }, [toast]);
  const [sending, setSending] = useState(false);

  useEffect(() => () => {
    if (file) URL.revokeObjectURL(file.url);
  }, [file]);

  const pickFile = (f: File | undefined) => {
    setFileErr('');
    if (!f) return;
    if (!/^image\/(jpeg|png)$/.test(f.type)) return setFileErr('Use a JPG or PNG image.');
    if (f.size > MAX_BYTES) return setFileErr('Image must be 5 MB or smaller.');
    setFile({ name: f.name, url: URL.createObjectURL(f), blob: f });
  };

  const addRegField = () => setRegFields((fs) => [...fs, { label: '', type: 'text', required: false, choices: '' }]);
  const removeRegField = (i: number) => setRegFields((fs) => fs.filter((_, idx) => idx !== i));
  const updateRegField = (i: number, patch: Partial<RegFieldDraft>) =>
    setRegFields((fs) => fs.map((f, idx) => (idx === i ? { ...f, ...patch } : f)));

  const handleUploadSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !file) {
      setFileErr(!file ? 'Add a poster image.' : '');
      return;
    }
    setSending(true);
    setFileErr('');
    try {
      const form = new FormData();
      form.append('image', file.blob);
      form.append('headline', title.trim());
      if (desc.trim()) form.append('description', desc.trim());
      if (date) form.append('date', date);
      if (time) form.append('time', time);
      if (venue.trim()) form.append('venue', venue.trim());
      if (contact.trim()) form.append('contact', contact.trim());
      form.append('buttonLabel', cta);
      const cleanedFields = regFields
        .filter((f) => f.label.trim())
        .map((f) => ({
          label: f.label.trim(),
          type: f.type,
          required: f.required,
          ...(f.type === 'choice' ? { choices: f.choices.split(',').map((c) => c.trim()).filter(Boolean) } : {}),
        }));
      if (cleanedFields.length) form.append('regFields', JSON.stringify(cleanedFields));
      await adminApi('posters/', { method: 'POST', body: form, raw: true });
      setSentMsg(`“${title.trim()}” was sent to the main admin. It goes live on the hero once approved.`);
      setTitle('');
      setDesc('');
      setVenue('');
      setContact('');
      setDate('');
      setTime('');
      setFile(null);
      setRegFields([]);
      posters.reload();
    } catch (err) {
      setFileErr(errorMessage(err, 'Could not send the poster.'));
    } finally {
      setSending(false);
    }
  };

  const pending = requestsList.filter((r) => r.status === 'PENDING').length;
  const approved = requestsList.filter((r) => r.status === 'APPROVED').length;
  const rejected = requestsList.filter((r) => r.status === 'REJECTED').length;
  const onHero = events.filter((e) => e.status === 'LIVE' || e.status === 'UPCOMING');
  const expected = liveEvent?.volunteers?.total ?? 50;

  /** Each local admin sees only their team's tools. */
  const groups: NavGroup[] =
    team === 'attendance'
      ? [
          { label: 'Today', items: [{ key: 'today', label: 'Today', icon: Home }] },
          {
            label: 'Attendance',
            items: [
              { key: 'scan', label: 'Scan attendance', icon: Camera, badge: 'LIVE', tone: 'green', hint: 'qr camera check in' },
              { key: 'log', label: 'Check-in log', icon: ListChecks, badge: checkedToday || undefined },
            ],
          },
          { label: 'Account', items: [{ key: 'settings', label: 'Preferences', icon: Settings }] },
        ]
      : [
          { label: 'Today', items: [{ key: 'today', label: 'Overview', icon: Home }] },
          {
            label: 'Hero posters',
            items: [
              { key: 'upload', label: 'New poster update', icon: Image, hint: 'upload hero slide' },
              { key: 'history', label: 'My requests', icon: History, badge: pending || undefined, tone: 'red' },
            ],
          },
          { label: 'Events', items: [{ key: 'events', label: 'Events on the hero', icon: CalendarDays }] },
          { label: 'Learn & Act', items: [{ key: 'learning', label: 'Learning content', icon: BookOpen, hint: 'quiz riddle skill bites manuals learning paths' }] },
          { label: 'Account', items: [{ key: 'settings', label: 'Preferences', icon: Settings }] },
        ];

  const notices: AdminNotice[] =
    team === 'attendance'
      ? liveEvent
        ? [{ id: 'live', title: liveEvent.status === 'LIVE' ? 'Event live now' : 'Next event', body: `${liveEvent.title} · ${liveEvent.venue}`, when: 'Today', go: 'scan' }]
        : []
      : requestsList.slice(0, 4).map((r) => ({
          id: r.id,
          title: `${r.status === 'PENDING' ? 'Waiting' : r.status === 'APPROVED' ? 'Approved' : 'Rejected'}: ${r.title}`,
          body: r.details,
          when: r.submittedOn,
          go: 'history',
        }));

  /** Pre-fill the poster form from an event that is already on the hero. */
  const requestUpdate = (id: string) => {
    const e = events.find((x) => x.id === id);
    if (!e) return;
    setTitle(e.title);
    setDesc(e.description.slice(0, 160));
    setVenue(e.venue);
    setContact(e.contact);
    setActiveKey('upload');
  };

  const handleLogout = async () => {
    await adminSignOut();
    endAdminSession();
    navigate('/login');
  };

  return (
    <AdminShell
      groups={groups}
      active={activeKey}
      onNav={setActiveKey}
      roleLabel={`Local admin · ${team === 'attendance' ? 'Attendance' : 'Events'}`}
      roleTone={team}
      user={{ name: session?.name ?? 'Local admin', email: session?.email ?? '' }}
      notices={notices}
      onLogout={handleLogout}
    >
      <div className="la-dash">
        {/* ───── Attendance team: Today ───── */}
        {activeKey === 'today' && team === 'attendance' && (
          <div className="mo">
            <section className="mo-hero">
              <div>
                <span className="mo-hero__eyebrow">
                  {TEAM_LABEL.attendance} · {session?.name}
                </span>
                <h2>Verify who showed up — one scan each.</h2>
                <div className="mo-hero__chips">
                  <button onClick={() => setActiveKey('log')}>
                    <ScanLine size={14} /> {checkedToday} checked in today
                  </button>
                  <button onClick={() => setActiveKey('scan')}>
                    <Clock size={14} /> {liveEvent ? `Starts ${liveEvent.startTime}` : 'No event today'}
                  </button>
                </div>
              </div>
              <div className="mo-quick">
                <button onClick={() => setActiveKey('scan')}>
                  <Camera size={17} />
                  <span>Start scanning</span>
                  <ArrowRight size={14} />
                </button>
                <button onClick={() => setActiveKey('log')}>
                  <ListChecks size={17} />
                  <span>Today’s log</span>
                  <ArrowRight size={14} />
                </button>
              </div>
            </section>

            <div className="as-grid as-grid--main">
              <AdminCard title="Live event" sub="Attendance you scan here is credited to the live event">
                {liveEvent ? (
                  <div className="lt-event">
                    {liveEvent.image && <img src={liveEvent.image} alt="" />}
                    <div>
                      <span className={`as-pill ${liveEvent.status === 'LIVE' ? 'is-green' : 'is-blue'}`}>{liveEvent.status === 'LIVE' ? '● LIVE' : 'UPCOMING'}</span>
                      <h3>{liveEvent.title}</h3>
                      <p>
                        <MapPin size={13} /> {liveEvent.venue} · {liveEvent.date} · {liveEvent.startTime}
                      </p>
                      <div className="lt-big">
                        <strong>{checkedToday}</strong>
                        <small>/ {expected} expected volunteers</small>
                      </div>
                      <div className="as-meter">
                        <span style={{ width: `${Math.min(100, (checkedToday / expected) * 100)}%` }} />
                      </div>
                      {liveEvent.status !== 'LIVE' && <p className="as-muted">Check-in opens when the main admin marks this event LIVE.</p>}
                    </div>
                  </div>
                ) : (
                  <p className="as-muted">There is no event to check people in to. The main admin creates events and marks one live.</p>
                )}
              </AdminCard>
              <AdminCard title="How to verify attendance">
                <ol className="lt-steps">
                  <li>
                    The volunteer opens <strong>Profile → My QR</strong> in their member dashboard.
                  </li>
                  <li>
                    Tap <strong>Scan attendance</strong> and point the camera at the code — or type their JAAGO ID.
                  </li>
                  <li>A green tick means the activity is verified on the member’s profile instantly. Duplicate scans are blocked.</li>
                </ol>
              </AdminCard>
            </div>
          </div>
        )}

        {/* ───── Event team: Overview ───── */}
        {activeKey === 'today' && team === 'events' && (
          <div className="mo">
            <section className="mo-hero">
              <div>
                <span className="mo-hero__eyebrow">
                  {TEAM_LABEL.events} · {session?.name}
                </span>
                <h2>Keep the landing hero fresh.</h2>
                <div className="mo-hero__chips">
                  <button onClick={() => setActiveKey('history')}>
                    <History size={14} /> {pending} waiting for approval
                  </button>
                  <button onClick={() => setActiveKey('events')}>
                    <CalendarDays size={14} /> {onHero.length} events on the hero
                  </button>
                </div>
              </div>
              <div className="mo-quick">
                <button onClick={() => setActiveKey('upload')}>
                  <ImageUp size={17} />
                  <span>New poster update</span>
                  <ArrowRight size={14} />
                </button>
                <button onClick={() => setActiveKey('events')}>
                  <CalendarDays size={17} />
                  <span>Update an event</span>
                  <ArrowRight size={14} />
                </button>
              </div>
            </section>

            <div className="as-grid as-grid--main">
              <AdminCard title="Your requests" sub="Changes reach the landing page only after the main admin approves them">
                <div className="lt-stats">
                  <div className="is-amber">
                    <strong>{pending}</strong>
                    <small>Waiting</small>
                  </div>
                  <div className="is-green">
                    <strong>{approved}</strong>
                    <small>Approved</small>
                  </div>
                  <div className="is-red">
                    <strong>{rejected}</strong>
                    <small>Rejected</small>
                  </div>
                </div>
              </AdminCard>
              <AdminCard title="Good poster checklist">
                <ol className="lt-steps">
                  <li>
                    Landscape image, <strong>16:9</strong>, under 5 MB.
                  </li>
                  <li>Headline under 6 words; date, time and venue filled in.</li>
                  <li>
                    The main admin marks an approved event <strong>Live</strong> on the event day — live events show first.
                  </li>
                </ol>
              </AdminCard>
            </div>
          </div>
        )}

        {activeKey === 'learning' && team === 'events' && <LearningContentManager notify={setToast} />}

        {activeKey === 'scan' && <AttendanceScanner eventName={liveEvent ? `${liveEvent.title} · ${liveEvent.venue}` : 'No live event'} eventId={liveEvent ? Number(liveEvent.id) : undefined} capacity={expected} onChange={today.reload} />}

        {activeKey === 'log' && (
          <AdminCard title="Today’s check-ins" sub={`${checkedToday} scanned today, from every desk`}>
            {checkins.length === 0 ? (
              <p className="as-muted">No one checked in yet. Open Scan attendance to start.</p>
            ) : (
              <ul className="lt-log">
                {checkins.map((c, i) => (
                  <li key={`${c.jaagoId}-${i}`}>
                    <b>{c.jaagoId}</b>
                    <span>
                      {c.name} · {c.at}
                    </span>
                    <span className="as-pill is-green">{c.manual ? 'Manual' : 'Verified'}</span>
                  </li>
                ))}
              </ul>
            )}
          </AdminCard>
        )}

        {activeKey === 'events' && (
          <AdminCard title="Events on the landing hero" sub="Need to change a venue, time or poster? Send an update request.">
            <ul className="lt-up">
              {onHero.map((e) => (
                <li key={e.id}>
                  {e.image && <img src={e.image} alt="" />}
                  <div>
                    <strong>{e.title}</strong>
                    <small>
                      <span className={`as-pill ${e.status === 'LIVE' ? 'is-green' : 'is-blue'}`}>{e.status === 'LIVE' ? 'LIVE' : 'UPCOMING'}</span> {e.date} · {e.venue}
                    </small>
                  </div>
                  <button className="as-btn as-btn--ghost" onClick={() => requestUpdate(e.id)}>
                    Request update
                  </button>
                </li>
              ))}
            </ul>
          </AdminCard>
        )}

        {activeKey === 'upload' && (
          <div className="la-grid">
            <form className="card la-upload" onSubmit={handleUploadSubmit}>
              <h3>Hero poster update</h3>
              <p className="section-subtitle">Poster image plus the details shown on the landing hero slide.</p>

              <label className="la-dropzone">
                <input type="file" accept="image/jpeg,image/png" hidden onChange={(e) => pickFile(e.target.files?.[0])} />
                <Upload size={30} color="#c2410c" />
                <span className="la-dropzone-text">{file ? file.name : 'Click to choose the poster image'}</span>
                <span className="la-dropzone-hint">JPG or PNG, up to 5 MB · landscape 16:9 works best</span>
              </label>
              {fileErr && <p className="la-error">{fileErr}</p>}

              <div className="la-form">
                <label>Headline *</label>
                <input className="la-input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Mega Blood Donation Camp" required />
                <label>Short description</label>
                <textarea className="la-input" rows={2} maxLength={160} value={desc} onChange={(e) => setDesc(e.target.value)} placeholder="One or two lines shown under the headline" />
                <div className="la-form-row">
                  <div>
                    <label>Button</label>
                    <select className="la-input" value={cta} onChange={(e) => setCta(e.target.value)}>
                      {['Register', 'Explore', 'Join mission', 'Donate items', 'Learn more'].map((c) => (
                        <option key={c}>{c}</option>
                      ))}
                    </select>
                  </div>
                </div>
                <div className="la-form-row">
                  <div>
                    <label>Date</label>
                    <input className="la-input" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
                  </div>
                  <div>
                    <label>Start time</label>
                    <input className="la-input" type="time" value={time} onChange={(e) => setTime(e.target.value)} />
                  </div>
                </div>
                <label>Venue</label>
                <input className="la-input" value={venue} onChange={(e) => setVenue(e.target.value)} placeholder="e.g. SUM Hospital, Bhubaneswar" />
                <label>Contact (shown on the event page)</label>
                <input className="la-input" value={contact} onChange={(e) => setContact(e.target.value)} placeholder="Name · phone" />
              </div>

              <div className="la-regfields">
                <div className="la-regfields__head">
                  <label>Extra registration questions (optional)</label>
                  <button type="button" className="as-btn as-btn--ghost" onClick={addRegField}>
                    <Plus size={14} /> Add question
                  </button>
                </div>
                <p className="la-req-meta">
                  Every event already asks for full name, email and phone number — that part is automatic. Add
                  anything else you need here; a member sees it as a short form when they register.
                </p>
                {regFields.map((f, i) => (
                  <div className="la-regfield-row" key={i}>
                    <input
                      className="la-input"
                      value={f.label}
                      onChange={(e) => updateRegField(i, { label: e.target.value })}
                      placeholder="e.g. T-shirt size"
                    />
                    <select className="la-input" value={f.type} onChange={(e) => updateRegField(i, { type: e.target.value as RegFieldDraft['type'] })}>
                      <option value="text">Text</option>
                      <option value="number">Number</option>
                      <option value="choice">Choice</option>
                      <option value="email">Email</option>
                      <option value="phone">Phone</option>
                    </select>
                    {f.type === 'choice' && (
                      <input
                        className="la-input"
                        value={f.choices}
                        onChange={(e) => updateRegField(i, { choices: e.target.value })}
                        placeholder="Options, comma separated"
                      />
                    )}
                    <label className="la-regfield-required">
                      <input type="checkbox" checked={f.required} onChange={(e) => updateRegField(i, { required: e.target.checked })} />
                      Required
                    </label>
                    <button type="button" className="la-x" onClick={() => removeRegField(i)} aria-label="Remove question">
                      <Trash2 size={14} />
                    </button>
                  </div>
                ))}
              </div>

              <button type="submit" className="as-btn" disabled={sending} style={{ width: '100%', marginTop: 14, padding: '12px 14px' }}>
                {sending ? 'Sending…' : 'Send to main admin for approval'}
              </button>
              {sentMsg && (
                <div className="la-success-toast" style={{ marginTop: 12, marginBottom: 0 }}>
                  {sentMsg}
                  <button type="button" className="la-x" onClick={() => setSentMsg('')} aria-label="Dismiss">
                    <X size={14} />
                  </button>
                </div>
              )}
            </form>

            <div className="la-right">
              <div className="card la-preview">
                <span className="la-preview-label">Hero preview</span>
                <div className="la-preview-slide" style={file ? { backgroundImage: `url(${file.url})` } : undefined}>
                  {!file && <span className="la-preview-empty">Poster image appears here</span>}
                  <div className="la-preview-copy">
                    <span className="la-preview-badge">UPCOMING</span>
                    <strong>{title || 'Your headline'}</strong>
                    {desc && <p>{desc}</p>}
                    <em>{[venue, date && new Date(date).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }), time].filter(Boolean).join(' · ') || 'Venue · date · time'}</em>
                    <span className="la-preview-cta">{cta} →</span>
                  </div>
                </div>
                <p className="la-req-meta" style={{ marginTop: 10 }}>
                  The main admin decides when an approved event goes LIVE; live events always show first on the hero slider.
                </p>
              </div>
              <RequestList list={requestsList.slice(0, 3)} onAll={() => setActiveKey('history')} />
            </div>
          </div>
        )}

        {activeKey === 'history' && <RequestList list={requestsList} />}

        {activeKey === 'settings' && (
          <>
          <AdminCard title="Preferences" sub={team === 'attendance' ? 'Camera and feedback for the scanner.' : 'Notifications for your poster requests.'} className="la-prefs">
            {(team === 'attendance'
              ? [
                  ['Vibrate on scan', 'Short haptic pulse when a QR is accepted'],
                  ['Use back camera', 'Prefer the rear camera on phones'],
                ]
              : [
                  ['Email me on approval', 'Get an email when the main admin approves or rejects a poster'],
                  ['Remind me before events', 'Nudge to switch a poster to LIVE on event day'],
                ]
            ).map(([t, d]) => (
              <div key={t} className="la-pref">
                <div>
                  <strong>{t}</strong>
                  <p>{d}</p>
                </div>
                <span className="as-pill is-green">ON</span>
              </div>
            ))}
            <p className="as-muted">Signed in as {session?.email}. Ask the main admin to change your team.</p>
          </AdminCard>
          <AccountEmail />
          </>
        )}
      </div>
      {toast && (
        <div role="status" style={{ position: 'fixed', bottom: 20, right: 20, background: '#0f172a', color: '#fff', padding: '10px 16px', borderRadius: 10, zIndex: 50, maxWidth: 360 }}>
          {toast}
        </div>
      )}
    </AdminShell>
  );
}

function RequestList({ list, onAll }: { list: ApprovalRequest[]; onAll?: () => void }) {
  return (
    <AdminCard
      title="Poster requests"
      sub="Newest first"
      action={
        onAll && (
          <button className="as-btn as-btn--ghost" onClick={onAll}>
            View all
          </button>
        )
      }
    >
      <ul className="la-reqs">
        {list.map((r) => (
          <li key={r.id}>
            <div>
              <strong>{r.title}</strong>
              <small>
                {r.submittedBy} · {r.submittedOn}
                {r.eventVenue ? ` · ${r.eventVenue} · ${r.eventDate}` : ''}
                {r.status === 'REJECTED' && r.rejectReason ? ` · Reason: ${r.rejectReason}` : ''}
              </small>
            </div>
            <span className={`as-pill ${r.status === 'PENDING' ? 'is-amber' : r.status === 'APPROVED' ? 'is-green' : 'is-red'}`}>{r.status === 'PENDING' ? 'Waiting' : r.status === 'APPROVED' ? 'Approved' : 'Rejected'}</span>
          </li>
        ))}
      </ul>
    </AdminCard>
  );
}
