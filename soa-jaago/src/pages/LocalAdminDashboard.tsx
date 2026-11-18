// SOA JAAGO — Local admin workspace (admin portal).
// A local admin belongs to ONE team:
//   • attendance → scans member profile QR codes at events
//   • events     → updates hero posters + their landing details (sent to the main admin for approval)
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Camera, Image, Settings, Upload, History, X, Home, ListChecks, CalendarDays, ScanLine, ArrowRight, Clock, MapPin, ImageUp,
} from 'lucide-react';
import AdminShell, { AdminCard } from '../admin/AdminShell';
import type { NavGroup, AdminNotice } from '../admin/AdminShell';
import { useApp } from '../context/AppContext';
import AttendanceScanner, { readCheckins } from '../admin/AttendanceScanner';
import { getAdminSession, endAdminSession, TEAM_LABEL } from '../admin/adminAuth';
import { LOCAL_ADMIN_REQUESTS, EVENTS, type ApprovalRequest } from '../data/mockData';
import '../components/layout/dashboardShared.css';
import '../admin/adminHome.css';
import './LocalAdminDashboard.css';

const MAX_BYTES = 5 * 1024 * 1024;

export default function LocalAdminDashboard() {
  const navigate = useNavigate();
  const { isLoggedIn, login, logout } = useApp();
  const session = getAdminSession();
  const team = session?.team ?? 'attendance';
  const [activeKey, setActiveKey] = useState('today');
  const liveEvent = EVENTS.find((e) => e.status === 'LIVE') ?? EVENTS[0];
  const [checkins, setCheckins] = useState(readCheckins);

  // Hero poster form (event team)
  const [file, setFile] = useState<{ name: string; url: string } | null>(null);
  const [fileErr, setFileErr] = useState('');
  const [title, setTitle] = useState('');
  const [desc, setDesc] = useState('');
  const [status, setStatus] = useState<'LIVE' | 'UPCOMING'>('UPCOMING');
  const [date, setDate] = useState('');
  const [time, setTime] = useState('');
  const [venue, setVenue] = useState('');
  const [contact, setContact] = useState('');
  const [cta, setCta] = useState('Register');
  const [sentMsg, setSentMsg] = useState('');
  const [requestsList, setRequestsList] = useState<ApprovalRequest[]>(LOCAL_ADMIN_REQUESTS);

  useEffect(() => {
    if (!isLoggedIn) login('local-admin');
  }, [isLoggedIn, login]);

  useEffect(() => () => {
    if (file) URL.revokeObjectURL(file.url);
  }, [file]);

  // refresh the check-in count whenever the team returns from the scanner
  useEffect(() => {
    setCheckins(readCheckins());
  }, [activeKey]);

  const pickFile = (f: File | undefined) => {
    setFileErr('');
    if (!f) return;
    if (!/^image\/(jpeg|png)$/.test(f.type)) return setFileErr('Use a JPG or PNG image.');
    if (f.size > MAX_BYTES) return setFileErr('Image must be 5 MB or smaller.');
    setFile({ name: f.name, url: URL.createObjectURL(f) });
  };

  const handleUploadSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !file) {
      setFileErr(!file ? 'Add a poster image.' : '');
      return;
    }
    const when = [date && new Date(date).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }), time].filter(Boolean).join(' · ');
    const newReq: ApprovalRequest = {
      id: `lar-${Date.now()}`,
      type: 'poster',
      title: title.trim(),
      details: `${status} · ${venue || 'Venue TBA'}${when ? ` · ${when}` : ''} · button “${cta}”`,
      submittedBy: session?.name ?? 'Event team',
      submittedOn: 'Just now',
      status: 'PENDING',
      eventVenue: venue || 'Venue TBA',
      eventDate: when || 'Date TBA',
    };
    setRequestsList([newReq, ...requestsList]);
    setSentMsg(`“${newReq.title}” was sent to the main admin. It goes live on the hero once approved.`);
    setTitle('');
    setDesc('');
    setVenue('');
    setContact('');
    setDate('');
    setTime('');
    setFile(null);
  };

  const pending = requestsList.filter((r) => r.status === 'PENDING').length;
  const approved = requestsList.filter((r) => r.status === 'APPROVED').length;
  const rejected = requestsList.filter((r) => r.status === 'REJECTED').length;
  const onHero = EVENTS.filter((e) => e.status === 'LIVE' || e.status === 'UPCOMING');
  const expected = liveEvent.volunteers?.total ?? 50;

  /** Each local admin sees only their team's tools. */
  const groups: NavGroup[] =
    team === 'attendance'
      ? [
          { label: 'Today', items: [{ key: 'today', label: 'Today', icon: Home }] },
          {
            label: 'Attendance',
            items: [
              { key: 'scan', label: 'Scan attendance', icon: Camera, badge: 'LIVE', tone: 'green', hint: 'qr camera check in' },
              { key: 'log', label: 'Check-in log', icon: ListChecks, badge: checkins.length || undefined },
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
          { label: 'Account', items: [{ key: 'settings', label: 'Preferences', icon: Settings }] },
        ];

  const notices: AdminNotice[] =
    team === 'attendance'
      ? [{ id: 'live', title: 'Event live now', body: `${liveEvent.title} · ${liveEvent.venue}`, when: 'Today', go: 'scan' }]
      : requestsList.slice(0, 4).map((r) => ({
          id: r.id,
          title: `${r.status === 'PENDING' ? 'Waiting' : r.status === 'APPROVED' ? 'Approved' : 'Rejected'}: ${r.title}`,
          body: r.details,
          when: r.submittedOn,
          go: 'history',
        }));

  /** Pre-fill the poster form from an event that is already on the hero. */
  const requestUpdate = (id: string) => {
    const e = EVENTS.find((x) => x.id === id);
    if (!e) return;
    setTitle(e.title);
    setDesc(e.description.slice(0, 160));
    setVenue(e.venue);
    setContact(e.contact);
    setStatus(e.status === 'LIVE' ? 'LIVE' : 'UPCOMING');
    setActiveKey('upload');
  };

  const handleLogout = () => {
    endAdminSession();
    logout();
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
                    <ScanLine size={14} /> {checkins.length} checked in today
                  </button>
                  <button onClick={() => setActiveKey('scan')}>
                    <Clock size={14} /> Starts {liveEvent.startTime}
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
              <AdminCard title="Live event" sub="Attendance you scan here is credited to this event">
                <div className="lt-event">
                  <img src={liveEvent.image} alt="" />
                  <div>
                    <span className="as-pill is-green">● LIVE</span>
                    <h3>{liveEvent.title}</h3>
                    <p>
                      <MapPin size={13} /> {liveEvent.venue} · {liveEvent.date} · {liveEvent.startTime}
                    </p>
                    <div className="lt-big">
                      <strong>{checkins.length}</strong>
                      <small>/ {expected} expected volunteers</small>
                    </div>
                    <div className="as-meter">
                      <span style={{ width: `${Math.min(100, (checkins.length / expected) * 100)}%` }} />
                    </div>
                  </div>
                </div>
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
                    Switch to <strong>Live now</strong> only on the event day — live posters show first.
                  </li>
                </ol>
              </AdminCard>
            </div>
          </div>
        )}

        {activeKey === 'scan' && <AttendanceScanner eventName={`${liveEvent.title} · ${liveEvent.venue}`} capacity={expected} />}

        {activeKey === 'log' && (
          <AdminCard title="Today’s check-ins" sub={`${checkins.length} scanned on this device · ${liveEvent.title}`}>
            {checkins.length === 0 ? (
              <p className="as-muted">No one checked in yet. Open Scan attendance to start.</p>
            ) : (
              <ul className="lt-log">
                {checkins.map((c) => (
                  <li key={c.jaagoId}>
                    <b>{c.jaagoId}</b>
                    <span>{c.at}</span>
                    <span className="as-pill is-green">Verified</span>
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
                  <img src={e.image} alt="" />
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
                    <label>Status</label>
                    <select className="la-input" value={status} onChange={(e) => setStatus(e.target.value as 'LIVE' | 'UPCOMING')}>
                      <option value="UPCOMING">Upcoming</option>
                      <option value="LIVE">Live now</option>
                    </select>
                  </div>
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

              <button type="submit" className="as-btn" style={{ width: '100%', marginTop: 14, padding: '12px 14px' }}>
                Send to main admin for approval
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
                    <span className={`la-preview-badge ${status === 'LIVE' ? 'is-live' : ''}`}>{status === 'LIVE' ? '● LIVE' : 'UPCOMING'}</span>
                    <strong>{title || 'Your headline'}</strong>
                    {desc && <p>{desc}</p>}
                    <em>{[venue, date && new Date(date).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }), time].filter(Boolean).join(' · ') || 'Venue · date · time'}</em>
                    <span className="la-preview-cta">{cta} →</span>
                  </div>
                </div>
                <p className="la-req-meta" style={{ marginTop: 10 }}>
                  Live posters are always shown first on the hero slider.
                </p>
              </div>
              <RequestList list={requestsList.slice(0, 3)} onAll={() => setActiveKey('history')} />
            </div>
          </div>
        )}

        {activeKey === 'history' && <RequestList list={requestsList} />}

        {activeKey === 'settings' && (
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
        )}
      </div>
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
              </small>
            </div>
            <span className={`as-pill ${r.status === 'PENDING' ? 'is-amber' : r.status === 'APPROVED' ? 'is-green' : 'is-red'}`}>{r.status === 'PENDING' ? 'Waiting' : r.status === 'APPROVED' ? 'Approved' : 'Rejected'}</span>
          </li>
        ))}
      </ul>
    </AdminCard>
  );
}
