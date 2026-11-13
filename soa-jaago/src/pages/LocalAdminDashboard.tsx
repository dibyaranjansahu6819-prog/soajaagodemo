// SOA JAAGO — Local admin workspace (admin portal).
// A local admin belongs to ONE team:
//   • attendance → scans member profile QR codes at events
//   • events     → updates hero posters + their landing details (sent to the main admin for approval)
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Camera, Image, Settings, Upload, History, X } from 'lucide-react';
import DashboardLayout from '../components/layout/DashboardLayout';
import type { SidebarItem } from '../components/layout/DashboardLayout';
import { useApp } from '../context/AppContext';
import AttendanceScanner from '../admin/AttendanceScanner';
import { getAdminSession, endAdminSession, TEAM_LABEL } from '../admin/adminAuth';
import { LOCAL_ADMIN_REQUESTS, EVENTS, type ApprovalRequest } from '../data/mockData';
import '../components/layout/dashboardShared.css';
import './LocalAdminDashboard.css';

const ITEMS_BY_TEAM: Record<'attendance' | 'events', SidebarItem[]> = {
  attendance: [
    { key: 'scan', label: 'Scan Attendance', icon: Camera },
    { key: 'settings', label: 'Settings', icon: Settings },
  ],
  events: [
    { key: 'upload', label: 'Hero Poster Updates', icon: Image },
    { key: 'history', label: 'My Requests', icon: History },
    { key: 'settings', label: 'Settings', icon: Settings },
  ],
};

const MAX_BYTES = 5 * 1024 * 1024;

export default function LocalAdminDashboard() {
  const navigate = useNavigate();
  const { isLoggedIn, login, logout } = useApp();
  const session = getAdminSession();
  const team = session?.team ?? 'attendance';
  const items = ITEMS_BY_TEAM[team];
  const [activeKey, setActiveKey] = useState(items[0].key);
  const liveEvent = EVENTS.find((e) => e.status === 'LIVE') ?? EVENTS[0];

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

  const handleLogout = () => {
    endAdminSession();
    logout();
    navigate('/login');
  };

  return (
    <DashboardLayout
      sidebarItems={items}
      activeKey={activeKey}
      onNavChange={setActiveKey}
      brandLabel="SOA JAAGO"
      brandSub="LOCAL ADMIN"
      onLogout={handleLogout}
    >
      <div className="la-dash">
        <div className="la-banner">
          <span className="la-banner-title">
            {session?.name ?? 'Local admin'} · {TEAM_LABEL[team]}
          </span>
          {team === 'attendance' ? (
            <span className="la-banner-event">
              <span className="la-live-dot">●</span> {liveEvent.title} | {liveEvent.date} | {liveEvent.venue}
            </span>
          ) : (
            <span className="la-banner-event">Poster changes reach the landing page only after main-admin approval.</span>
          )}
        </div>

        {activeKey === 'scan' && <AttendanceScanner eventName={`${liveEvent.title} · ${liveEvent.venue}`} capacity={liveEvent.volunteers?.total ?? 50} />}

        {activeKey === 'upload' && (
          <div className="la-grid">
            <form className="card la-upload" onSubmit={handleUploadSubmit}>
              <h3>New hero poster</h3>
              <p className="section-subtitle">Poster image plus the details shown on the landing hero slide.</p>

              <label className="la-dropzone">
                <input type="file" accept="image/jpeg,image/png" hidden onChange={(e) => pickFile(e.target.files?.[0])} />
                <Upload size={30} color="#2563eb" />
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

              <button type="submit" className="btn btn-primary" style={{ width: '100%', marginTop: 14 }}>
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

        {activeKey === 'history' && (
          <div className="md-subview">
            <div className="md-subview-header">
              <div>
                <h2>My poster requests</h2>
                <p>Everything you sent to the main admin, newest first.</p>
              </div>
            </div>
            <RequestList list={requestsList} />
          </div>
        )}

        {activeKey === 'settings' && (
          <div className="md-subview">
            <div className="md-subview-header">
              <div>
                <h2>Preferences</h2>
                <p>{team === 'attendance' ? 'Camera and feedback for the scanner.' : 'Notifications for your poster requests.'}</p>
              </div>
            </div>
            <div className="card ad-panel" style={{ maxWidth: 520 }}>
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
                <div key={t} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 16, marginBottom: 16 }}>
                  <div>
                    <strong>{t}</strong>
                    <p style={{ fontSize: 12, color: '#64748b' }}>{d}</p>
                  </div>
                  <span className="badge badge-live">ON</span>
                </div>
              ))}
              <p style={{ fontSize: 12, color: '#64748b' }}>Signed in as {session?.email}. Ask the main admin to change your team.</p>
            </div>
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}

function RequestList({ list, onAll }: { list: ApprovalRequest[]; onAll?: () => void }) {
  return (
    <div className="card la-requests">
      <div className="md-card-header">
        <h3 className="md-card-title">Recent requests</h3>
        {onAll && (
          <button className="section-link" onClick={onAll}>
            View all →
          </button>
        )}
      </div>
      {list.map((r) => (
        <div key={r.id} className="la-request-item">
          <div className="la-req-thumb" />
          <div className="la-req-info">
            <strong>{r.title}</strong>
            <span className="la-req-meta">
              {r.submittedBy} • {r.submittedOn}
            </span>
            {r.eventVenue && (
              <span className="la-req-meta">
                {r.eventVenue} • {r.eventDate}
              </span>
            )}
            <span className={`badge badge-${r.status === 'PENDING' ? 'pending' : 'approved'}`} style={{ marginTop: 4 }}>
              {r.status}
            </span>
          </div>
        </div>
      ))}
    </div>
  );
}
