import { useState, useEffect } from 'react';
import {
  Home, Rocket, Calendar, Users, CheckSquare, AlertTriangle, Gift, FileWarning,
  ClipboardList, Trophy, BarChart3, Settings, ShieldAlert, UserCog,
  Search, Upload, RefreshCw, Clapperboard, ShieldCheck, X
} from 'lucide-react';
import { BarChart, Bar, XAxis, YAxis, ResponsiveContainer, Cell } from 'recharts';
import AdminShell from '../admin/AdminShell';
import type { NavGroup, AdminNotice } from '../admin/AdminShell';
import MainOverview from '../admin/MainOverview';
import { useNavigate } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import LocalAdminManager from '../admin/LocalAdminManager';
import VideoLibraryManager from '../admin/VideoLibraryManager';
import TrustManager from '../admin/TrustManager';
import { badgeFor } from '../member/memberImpact';
import { endAdminSession, getAdminSession } from '../admin/adminAuth';
import {
  ENGAGEMENT_TREEMAP, PAGE_ANALYTICS,
  MISSIONS, EVENTS, DEMO_MEMBERS, DONATION_ITEMS, AI_FLAGGED_POSTS,
  LOCAL_ADMIN_REQUESTS, LEGENDS, EIGHT_PILLARS, type Mission
} from '../data/mockData';
import '../components/layout/dashboardShared.css';
import './AdminDashboard.css';



export default function AdminDashboard() {
  const navigate = useNavigate();
  const { isLoggedIn, login, logout, approvals, approveRequest, rejectRequest, sos, toggleSOS, setEventLive } = useApp();
  const [activeKey, setActiveKey] = useState('overview');
  // small confirmation toast instead of browser alert() pop-ups
  const [toast, setToast] = useState('');
  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(''), 3200);
    return () => window.clearTimeout(t);
  }, [toast]);

  // SOS state
  const [sosType, setSosType] = useState('Blood Emergency');
  const [sosMsg, setSosMsg] = useState('Urgent blood O- required at SUM Hospital, Bhubaneswar');

  // Mission CRUD
  const [adminMissions, setAdminMissions] = useState<Mission[]>(MISSIONS);
  const [showAddMissionModal, setShowAddMissionModal] = useState(false);
  const [newMissionTitle, setNewMissionTitle] = useState('');
  const [newMissionPillar, setNewMissionPillar] = useState('Education');
  const [newMissionLocation, setNewMissionLocation] = useState('Bhubaneswar');

  // Flagged posts
  // Most-reported first, then the newest (same order as sortReportQueue in member/communityAccess.ts)
  const [flaggedPosts, setFlaggedPosts] = useState(() => [...AI_FLAGGED_POSTS].sort((a, b) => b.reports - a.reports || b.score - a.score));

  // Local admin requests
  const [localRequests, setLocalRequests] = useState(LOCAL_ADMIN_REQUESTS);

  // Exam freeze setting
  const [freezeActive, setFreezeActive] = useState(true);
  const [freezeDate, setFreezeDate] = useState('15 Nov 2027');

  // Member search
  const [memberSearch, setMemberSearch] = useState('');

  useEffect(() => {
    if (!isLoggedIn) login('main-admin');
  }, [isLoggedIn, login]);

  const pendingApprovals = approvals.filter(a => a.status === 'PENDING');
  const session = getAdminSession();
  const pendingPosters = localRequests.filter((r) => r.status === 'PENDING').length;

  /** Grouped navigation — what a main admin actually needs, in the order they use it. */
  const NAV_GROUPS: NavGroup[] = [
    { label: 'Today', items: [{ key: 'overview', label: 'Overview', icon: Home }] },
    {
      label: 'Approvals',
      items: [
        { key: 'verify', label: 'Verify hours & proofs', icon: CheckSquare, badge: pendingApprovals.length, tone: 'red', hint: 'verification queue attendance donations' },
        { key: 'local-requests', label: 'Poster requests', icon: ClipboardList, badge: pendingPosters, tone: 'red', hint: 'local admin event team hero' },
        { key: 'flagged', label: 'Voices report queue', icon: FileWarning, badge: flaggedPosts.length, tone: 'red', hint: 'reported posts replies moderation' },
      ],
    },
    {
      label: 'Run JAAGO',
      items: [
        { key: 'events', label: 'Events & hero posters', icon: Calendar, hint: 'live poster carousel landing' },
        { key: 'missions', label: 'Missions', icon: Rocket },
        { key: 'sos', label: 'SOS control', icon: AlertTriangle, badge: sos.active ? 'ON' : undefined, tone: 'red', hint: 'emergency alert' },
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
        { key: 'videos', label: 'Video library', icon: Clapperboard, hint: 'youtube explore more videos' },
        { key: 'hall-of-fame', label: 'Honour wall', icon: Trophy, hint: 'hall of fame' },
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
    ...localRequests.filter((r) => r.status === 'PENDING').map((r) => ({ id: r.id, title: 'Poster request', body: `${r.title} — from ${r.submittedBy}`, when: r.submittedOn, go: 'local-requests' })),
    ...pendingApprovals.slice(0, 3).map((a) => ({ id: a.id, title: `Verify: ${a.title}`, body: a.details, when: a.submittedOn, go: 'verify' })),
    ...(sos.active ? [{ id: 'sos', title: 'SOS is active', body: sos.message, when: 'Now', go: 'sos' }] : []),
  ];

  // Create new mission
  const handleAddMission = (e: React.FormEvent) => {
    e.preventDefault();
    const newM: Mission = {
      id: `mi-${Date.now()}`,
      title: newMissionTitle,
      description: 'Newly created community initiative led by Core Committee.',
      status: 'Ongoing',
      image: 'https://images.unsplash.com/photo-1542601906990-b4d3fb778b09?w=600&h=400&fit=crop',
      pillar: newMissionPillar,
      location: newMissionLocation,
      startDate: 'Today',
      endDate: '30 Nov 2026',
      volunteers: { current: 1, total: 50 },
      score: 0, // legacy field — there is no JAAGO score
    };
    setAdminMissions([newM, ...adminMissions]);
    setShowAddMissionModal(false);
    setNewMissionTitle('');
    setToast(`Mission "${newM.title}" is live on the member dashboard.`);
  };

  return (
    <AdminShell
      groups={NAV_GROUPS}
      active={activeKey}
      onNav={setActiveKey}
      roleLabel="Main admin"
      user={{ name: session?.name ?? 'Main admin', email: session?.email ?? '' }}
      notices={notices}
      onLogout={() => {
        endAdminSession();
        logout();
        navigate('/login');
      }}
    >
      <div className="admin-dash">
        {/* ===================== TAB: OVERVIEW ===================== */}
        {activeKey === 'overview' && <MainOverview go={setActiveKey} posterRequests={localRequests} adminName={session?.name ?? 'Admin'} />}

        {/* ===================== TAB: MANAGE MISSIONS ===================== */}
        {activeKey === 'missions' && (
          <div className="md-subview">
            <div className="md-subview-header">
              <div>
                <h2>Manage Missions & Initiatives</h2>
                <p>Create, verify, and monitor ongoing community impact missions across Odisha.</p>
              </div>
              <button className="btn btn-primary" onClick={() => setShowAddMissionModal(true)}>
                + Create New Mission
              </button>
            </div>

            <div className="card ad-panel">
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
                  {adminMissions.map(m => (
                    <tr key={m.id}>
                      <td><strong>{m.title}</strong></td>
                      <td><span className="badge badge-upcoming">{m.pillar}</span></td>
                      <td>{m.location}</td>
                      <td>{m.volunteers.current} / {m.volunteers.total}</td>
                      <td>
                        <span className={`badge badge-${m.status === 'Ongoing' ? 'live' : 'completed'}`}>
                          {m.status}
                        </span>
                      </td>
                      <td>
                        <button
                          className="btn btn-secondary btn-sm"
                          onClick={() => {
                            setAdminMissions(prev =>
                              prev.map(x => (x.id === m.id ? { ...x, status: x.status === 'Ongoing' ? 'Completed' : 'Ongoing' } : x))
                            );
                          }}
                        >
                          Toggle Status
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* ===================== TAB: HERO & POSTER MANAGER (Architecture 5.5) ===================== */}
        {activeKey === 'events' && (
          <div className="md-subview">
            <div className="md-subview-header">
              <div>
                <h2>Hero Carousel & Poster Manager</h2>
                <p>Manage the homepage carousel slides. Toggle LIVE status to pin events to position #1 in real time.</p>
              </div>
              <button className="btn btn-primary" onClick={() => setToast('Select a new high-resolution poster image to upload...')}>
                <Upload size={14} /> Upload New Poster
              </button>
            </div>

            <div className="ad-poster-grid">
              {EVENTS.map(e => (
                <div key={e.id} className="card ad-poster-card">
                  <div className="ad-poster-img-wrap">
                    <img src={e.image} alt={e.title} className="ad-poster-img" />
                    <span className={`badge badge-${e.status.toLowerCase()} ad-poster-badge`}>
                      {e.status === 'LIVE' ? '🟢 LIVE' : e.status}
                    </span>
                  </div>
                  <div className="ad-poster-body">
                    <strong>{e.title}</strong>
                    <p style={{ fontSize: 12, color: '#64748b' }}>Venue: {e.venue} · Date: {e.date}</p>
                    <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
                      <button
                        className={`btn btn-sm ${e.status === 'LIVE' ? 'btn-secondary' : 'btn-success'}`}
                        style={{ flex: 1 }}
                        onClick={() => {
                          setEventLive(e.id);
                          setToast(`Pinned "${e.title}" as LIVE on the Landing Page!`);
                        }}
                      >
                        {e.status === 'LIVE' ? 'Currently LIVE' : 'Set as LIVE 🟢'}
                      </button>
                      <button
                        className="btn btn-outline btn-sm"
                        onClick={() => setToast(`Editing event details for ${e.title}...`)}
                      >
                        Edit
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ===================== TAB: MEMBERS & VOLUNTEERS ===================== */}
        {activeKey === 'members' && (
          <div className="md-subview">
            <div className="md-subview-header">
              <div>
                <h2>Members & Volunteers Directory (812 Total)</h2>
                <p>Semester badges, QR-verified events and hours, and Jaago Voices access. There is no JAAGO score.</p>
              </div>
              <div className="topbar-search" style={{ maxWidth: 260 }}>
                <Search size={15} color="#94a3b8" />
                <input
                  placeholder="Search members..."
                  value={memberSearch}
                  onChange={e => setMemberSearch(e.target.value)}
                />
              </div>
            </div>

            <div className="card ad-panel">
              <table className="ad-table">
                <thead>
                  <tr>
                    <th>Member</th>
                    <th>Role & organisation</th>
                    <th>Semester badge</th>
                    <th>Events attended</th>
                    <th>Verified hours</th>
                    <th>Voices</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {DEMO_MEMBERS.filter((m) => !memberSearch.trim() || `${m.name} ${m.email}`.toLowerCase().includes(memberSearch.trim().toLowerCase())).map((m, i) => {
                    // ✎ sample: semester and join date stand in for the profile fields
                    const badge = badgeFor({ semester: (i % 6) + 2, joinedAt: '2026-07-01' });
                    const events = Math.max(1, Math.round(m.verifiedHours / 4));
                    const trusted = events >= 2 && i % 3 !== 2;
                    return (
                      <tr key={m.id}>
                        <td style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                          <img src={m.avatar} alt="" style={{ width: 36, height: 36, borderRadius: '50%', objectFit: 'cover' }} />
                          <div>
                            <strong>{m.name}</strong>
                            <p style={{ fontSize: 11, color: '#64748b' }}>{m.email}</p>
                          </div>
                        </td>
                        <td>{m.profession} · {m.area || m.college || 'Odisha'}</td>
                        <td>
                          <span className="ad-badge" style={{ ['--b' as string]: badge.current.color }}>
                            {badge.current.name} · sem {badge.semester}
                          </span>
                        </td>
                        <td><strong>{events}</strong></td>
                        <td>{m.verifiedHours} hrs</td>
                        <td>
                          <span className={`ap-status${trusted ? ' is-on' : ''}`}>{trusted ? 'trusted' : 'read only'}</span>
                        </td>
                        <td>
                          <button className="btn btn-outline btn-sm" onClick={() => setToast(`Opening ${m.name}'s profile and activity log.`)}>
                            View profile
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* ===================== TAB: FULL VERIFICATION QUEUE ===================== */}
        {activeKey === 'verify' && (
          <div className="md-subview">
            <div className="md-subview-header">
              <div>
                <h2>Central Verification Queue</h2>
                <p>Verify volunteer hours proofs, donation items, event check-in batches, and photo submissions.</p>
              </div>
              <button
                className="btn btn-success btn-sm"
                onClick={() => {
                  pendingApprovals.forEach(a => approveRequest(a.id));
                  setToast('✅ Approved all pending submissions in bulk!');
                }}
              >
                Approve All Pending ({pendingApprovals.length})
              </button>
            </div>

            <div className="card ad-panel">
              <table className="ad-table">
                <thead>
                  <tr>
                    <th>Type</th>
                    <th>Volunteer / Submitter</th>
                    <th>Details & Claim</th>
                    <th>Timestamp</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {pendingApprovals.map(a => (
                    <tr key={a.id}>
                      <td><span className="badge badge-upcoming">{a.type}</span></td>
                      <td><strong>{a.submittedBy}</strong></td>
                      <td>{a.details}</td>
                      <td>{a.submittedOn}</td>
                      <td className="ad-actions">
                        <button className="btn btn-success btn-sm" onClick={() => approveRequest(a.id)}>✓ Approve</button>
                        <button className="btn btn-danger btn-sm" onClick={() => rejectRequest(a.id)}>✗ Reject</button>
                      </td>
                    </tr>
                  ))}
                  {pendingApprovals.length === 0 && (
                    <tr>
                      <td colSpan={5} style={{ textAlign: 'center', padding: 32, color: '#94a3b8' }}>
                        🎉 Queue clear! No pending items waiting for verification.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* ===================== TAB: SOS CONTROL ===================== */}
        {activeKey === 'sos' && (
          <div className="md-subview">
            <div className="card md-sos-station">
              <div className="md-sos-header">
                <ShieldAlert size={36} color="#ef4444" />
                <div>
                  <h2 style={{ color: '#ef4444' }}>JAAGO Emergency Beacon Dispatch Center</h2>
                  <p>Broadcast critical blood requests, disaster response, and campus safety alerts to all members via Supabase Realtime.</p>
                </div>
              </div>

              <div className="ad-two-col">
                <div>
                  <div className="ad-sos-toggle" style={{ marginBottom: 16 }}>
                    <span style={{ fontSize: 16, fontWeight: 700 }}>Universal SOS Beacon:</span>
                    <label className="ad-switch">
                      <input type="checkbox" checked={sos.active} onChange={toggleSOS} />
                      <span className="ad-slider"></span>
                    </label>
                    <span style={{ color: sos.active ? '#22c55e' : '#94a3b8', fontWeight: 700 }}>
                      {sos.active ? 'ACTIVE BROADCAST' : 'STANDBY'}
                    </span>
                  </div>

                  <label style={{ fontSize: 13, fontWeight: 600, display: 'block', marginBottom: 6 }}>Emergency Category</label>
                  <select className="ad-select" value={sosType} onChange={e => setSosType(e.target.value)}>
                    <option>Blood Emergency (SUM Hospital)</option>
                    <option>Disaster Relief (Cyclone/Flood Mobilization)</option>
                    <option>Medical Shortage Support</option>
                    <option>Campus Urgent Mobilization</option>
                  </select>

                  <label style={{ fontSize: 13, fontWeight: 600, display: 'block', margin: '12px 0 6px' }}>Broadcast Message (SMS/Push/Web Marquee)</label>
                  <textarea
                    className="ad-textarea"
                    rows={4}
                    value={sosMsg}
                    onChange={e => setSosMsg(e.target.value)}
                  />

                  <button
                    className="btn btn-danger btn-lg"
                    style={{ width: '100%', marginTop: 16 }}
                    onClick={() => {
                      if (!sos.active) toggleSOS();
                      setToast('🚨 Universal Emergency Beacon dispatched across all active platform banners!');
                    }}
                  >
                    ⚡ Transmit Live Emergency Beacon
                  </button>
                </div>

                <div className="card ad-panel" style={{ background: '#f8fafc' }}>
                  <h3 className="md-card-title">Live Responder Tracking</h3>
                  <div style={{ margin: '16px 0' }}>
                    <span style={{ fontSize: 32, fontWeight: 800, color: '#ef4444' }}>{sos.respondedCount}</span>
                    <span style={{ fontSize: 14, color: '#64748b', display: 'block' }}>Volunteers Confirmed Ready to Respond</span>
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    <div className="md-donation-history-item">
                      <div><strong>Aditya Rao (ECE 2nd Year)</strong><p style={{ fontSize: 11, color: '#64748b' }}>Blood Group: O- · 2 mins ago</p></div>
                      <span className="badge badge-approved">Confirmed</span>
                    </div>
                    <div className="md-donation-history-item">
                      <div><strong>Rohan Mishra (Local Volunteer)</strong><p style={{ fontSize: 11, color: '#64748b' }}>Blood Group: O+ · 5 mins ago</p></div>
                      <span className="badge badge-approved">Confirmed</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ===================== TAB: DONATIONS INVENTORY ===================== */}
        {activeKey === 'donations' && (
          <div className="md-subview">
            <div className="md-subview-header">
              <div>
                <h2>Donations & Inventory Management</h2>
                <p>Track old books, clothes, school bags, and saplings received from campus desks.</p>
              </div>
            </div>

            <div className="card ad-panel">
              <table className="ad-table">
                <thead>
                  <tr>
                    <th>Donor Name</th>
                    <th>Item Category</th>
                    <th>Quantity</th>
                    <th>Drop-off Point</th>
                    <th>Date</th>
                    <th>Status</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {DONATION_ITEMS.map(d => (
                    <tr key={d.id}>
                      <td><strong>{d.donorName}</strong></td>
                      <td><span className="badge badge-upcoming">{d.itemType}</span></td>
                      <td><strong>{d.quantity} units</strong></td>
                      <td>{d.dropOffLocation}</td>
                      <td>{d.date}</td>
                      <td>
                        <span className={`badge badge-${d.status === 'Verified' ? 'approved' : 'pending'}`}>
                          {d.status}
                        </span>
                      </td>
                      <td>
                        <button
                          className="btn btn-success btn-sm"
                          onClick={() => setToast(`Donation by ${d.donorName} marked verified — it now shows on their profile.`)}
                        >
                          Verify & Allocate
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* ===================== TAB: AI-FLAGGED CONTENT (Architecture 5.6.3) ===================== */}
        {activeKey === 'flagged' && (
          <div className="md-subview">
            <div className="md-subview-header">
              <div>
                <h2>Jaago Voices report queue</h2>
                <p>Reported posts and replies, most-reported first. Each row shows who vouched for the author, so the voucher can be contacted if the author is found guilty. Limits: members 3 posts + 20 replies a day, admins 10 + 100.</p>
              </div>
            </div>

            <div className="card ad-panel">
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
                  {flaggedPosts.map(f => (
                    <tr key={f.id}>
                      <td><strong>🚩 {f.reports}</strong></td>
                      <td>{f.type === 'post' ? 'Post' : 'Reply'}</td>
                      <td>
                        <strong>{f.author}</strong>
                        <br />
                        <small>vouched by {f.vouchedBy}</small>
                      </td>
                      <td><em>"{f.content}"</em></td>
                      <td>
                        <span className="badge badge-rejected">{f.flagReason}</span>
                        {f.score > 0 && <small style={{ display: 'block', marginTop: 4 }}>AI: {(f.score * 100).toFixed(0)}%</small>}
                      </td>
                      <td className="ad-actions">
                        <button
                          className="btn btn-outline btn-sm"
                          onClick={() => {
                            setFlaggedPosts(prev => prev.filter(x => x.id !== f.id));
                            setToast('Kept — the item stays live and its reports are cleared.');
                          }}
                        >
                          Keep
                        </button>
                        <button
                          className="btn btn-danger btn-sm"
                          onClick={() => {
                            setFlaggedPosts(prev => prev.filter(x => x.id !== f.id));
                            setToast(`Removed. ${f.author} is muted from Jaago Voices and their voucher ${f.vouchedBy} will be contacted.`);
                          }}
                        >
                          Remove & Mute
                        </button>
                      </td>
                    </tr>
                  ))}
                  {flaggedPosts.length === 0 && (
                    <tr>
                      <td colSpan={6} style={{ textAlign: 'center', padding: 24, color: '#94a3b8' }}>
                        ✅ Zero flagged violations! Community feed is clean.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* ===================== TAB: LOCAL ADMIN REQUESTS ===================== */}
        {activeKey === 'local-requests' && (
          <div className="md-subview">
            <div className="md-subview-header">
              <div>
                <h2>Local Admin Requests (Media & Attendance)</h2>
                <p>Media team poster uploads and event attendance logs submitted by Event Managers.</p>
              </div>
            </div>

            <div className="card ad-panel">
              <table className="ad-table">
                <thead>
                  <tr>
                    <th>Request Title</th>
                    <th>Submitted By</th>
                    <th>Venue / Date</th>
                    <th>Submitted</th>
                    <th>Status</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {localRequests.map(r => (
                    <tr key={r.id}>
                      <td><strong>{r.title}</strong></td>
                      <td>{r.submittedBy}</td>
                      <td>{r.eventVenue} · {r.eventDate}</td>
                      <td>{r.submittedOn}</td>
                      <td>
                        <span className={`badge badge-${r.status === 'APPROVED' ? 'approved' : 'pending'}`}>
                          {r.status}
                        </span>
                      </td>
                      <td className="ad-actions">
                        {r.status === 'PENDING' ? (
                          <>
                            <button
                              className="btn btn-success btn-sm"
                              onClick={() => {
                                setLocalRequests(prev =>
                                  prev.map(x => (x.id === r.id ? { ...x, status: 'APPROVED' } : x))
                                );
                                setToast(`Approved poster request for ${r.title}!`);
                              }}
                            >
                              ✓ Approve
                            </button>
                            <button
                              className="btn btn-danger btn-sm"
                              onClick={() => {
                                setLocalRequests(prev =>
                                  prev.map(x => (x.id === r.id ? { ...x, status: 'REJECTED' } : x))
                                );
                              }}
                            >
                              ✗ Reject
                            </button>
                          </>
                        ) : (
                          <span style={{ fontSize: 12, color: '#22c55e' }}>Published</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* ===================== TAB: HALL OF FAME SETTINGS ===================== */}
        {activeKey === 'hall-of-fame' && (
          <div className="md-subview">
            <div className="md-subview-header">
              <div>
                <h2>Hall of Fame & Annual Reset Manager (Architecture 7.2)</h2>
                <p>Configure yearly reset cycle for "Legends of the Year" (resets August 1st) and permanent All-Time inductees.</p>
              </div>
              <button
                className="btn btn-outline"
                onClick={() => setToast('Annual reset simulated: the 2025-26 honour wall was archived.')}
              >
                <RefreshCw size={14} /> Annual Reset Simulation
              </button>
            </div>

            <div className="ad-two-col">
              <div className="card ad-panel">
                <h3 className="md-card-title">🏆 Active Legends of the Year (2026-27)</h3>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 12, marginTop: 12 }}>
                  {LEGENDS.map(l => (
                    <div key={l.id} className="md-donation-history-item">
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                        <img src={l.avatar} alt={l.name} style={{ width: 36, height: 36, borderRadius: '50%' }} />
                        <div>
                          <strong>{l.name}</strong>
                          <p style={{ fontSize: 11, color: '#64748b' }}>{l.org} · {l.hours} verified hrs</p>
                        </div>
                      </div>
                      <span className="badge badge-live">👑 Inducted</span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="card ad-panel">
                <h3 className="md-card-title">Induction Criteria</h3>
                <p style={{ fontSize: 13, color: '#64748b', lineHeight: 1.6, marginTop: 8 }}>
                  • Minimum 300+ Verified Volunteer Service Hours.<br />
                  • Leadership in at least 3 distinct pillars.<br />
                  • Peer recommendation & Faculty Advisory endorsement.
                </p>
                <button
                  className="btn btn-primary"
                  style={{ width: '100%', marginTop: 24 }}
                  onClick={() => setToast('Nominations for the honour wall are open for next month.')}
                >
                  Open Next Semester Nominations
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ===================== TAB: ANALYTICS ===================== */}
        {activeKey === 'analytics' && (
          <div className="md-subview">
            <div className="md-subview-header">
              <div>
                <h2>Platform Analytics & NAAC Accreditation Metrics</h2>
                <p>Real-time analytics tracking engagement, volunteer growth, and societal value.</p>
              </div>
            </div>

            <div className="ad-two-col">
              <div className="card ad-panel">
                <h3 className="md-card-title">Pillar Engagement Treemap</h3>
                <div className="ad-treemap" style={{ marginTop: 12 }}>
                  {ENGAGEMENT_TREEMAP.map(item => (
                    <div
                      key={item.name}
                      className="ad-treemap-cell"
                      style={{ background: item.color, flexGrow: item.value / 200 }}
                    >
                      <span className="ad-treemap-name">{item.name}</span>
                      <span className="ad-treemap-val">{item.value.toLocaleString()}</span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="card ad-panel">
                <h3 className="md-card-title">Most Visited Platform Routes</h3>
                <ResponsiveContainer width="100%" height={260}>
                  <BarChart data={PAGE_ANALYTICS} layout="vertical">
                    <XAxis type="number" hide />
                    <YAxis type="category" dataKey="name" tick={{ fontSize: 11 }} width={120} />
                    <Bar dataKey="views" radius={[0, 4, 4, 0]}>
                      {PAGE_ANALYTICS.map((_, i) => (
                        <Cell key={i} fill="#2563eb" />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        )}

        {/* ===================== TAB: LOCAL ADMINS ===================== */}
        {activeKey === 'trust' && <TrustManager notify={setToast} />}

        {activeKey === 'local-admins' && <LocalAdminManager />}

        {/* ===================== TAB: VIDEO LIBRARY ===================== */}
        {activeKey === 'videos' && <VideoLibraryManager />}

        {/* ===================== TAB: SETTINGS ===================== */}
        {activeKey === 'settings' && (
          <div className="md-subview">
            <div className="md-subview-header">
              <div>
                <h2>Platform Settings & Policy Controls</h2>
                <p>Manage exam freeze schedules, point multipliers, and security rules.</p>
              </div>
            </div>

            <div className="card ad-panel" style={{ maxWidth: 600 }}>
              <h3 className="md-card-title">📚 Exam Season Freeze Controls</h3>
              <p style={{ fontSize: 13, color: '#64748b', marginBottom: 16 }}>
                Freezes volunteer streaks across campus during semester examinations so students are not penalized.
              </p>

              <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 16 }}>
                <span>Freeze Active:</span>
                <label className="ad-switch">
                  <input type="checkbox" checked={freezeActive} onChange={() => setFreezeActive(!freezeActive)} />
                  <span className="ad-slider"></span>
                </label>
                <strong>{freezeActive ? 'ACTIVE (Streaks Protected)' : 'OFF'}</strong>
              </div>

              <label style={{ fontSize: 13, fontWeight: 600, display: 'block', marginBottom: 6 }}>
                Scheduled Resume Date
              </label>
              <input
                type="text"
                className="la-input"
                style={{ marginBottom: 20 }}
                value={freezeDate}
                onChange={e => setFreezeDate(e.target.value)}
              />

              <button
                className="btn btn-primary"
                onClick={() => setToast(`Platform policy updated: Exam season freeze saved (Resume: ${freezeDate}).`)}
              >
                Save Settings
              </button>
            </div>
          </div>
        )}
      </div>

      {/* ===================== MODAL: CREATE MISSION ===================== */}
      {showAddMissionModal && (
        <div className="admin-sub-overlay" onClick={() => setShowAddMissionModal(false)}>
          <div className="card md-modal-card" onClick={e => e.stopPropagation()}>
            <div className="md-card-header">
              <h3 className="md-card-title">🚀 Create New Community Mission</h3>
              <button className="md-freeze__close" onClick={() => setShowAddMissionModal(false)}>✕</button>
            </div>
            <form onSubmit={handleAddMission}>
              <label style={{ fontSize: 13, fontWeight: 600, display: 'block', marginBottom: 4 }}>
                Mission Title
              </label>
              <input
                type="text"
                className="la-input"
                style={{ marginBottom: 12 }}
                placeholder="e.g. Village Literacy Drive — Jatni"
                value={newMissionTitle}
                onChange={e => setNewMissionTitle(e.target.value)}
                required
              />

              <label style={{ fontSize: 13, fontWeight: 600, display: 'block', marginBottom: 4 }}>
                Pillar
              </label>
              <select
                className="ad-select"
                style={{ marginBottom: 12 }}
                value={newMissionPillar}
                onChange={e => setNewMissionPillar(e.target.value)}
              >
                {EIGHT_PILLARS.map(p => (
                  <option key={p} value={p}>{p}</option>
                ))}
              </select>

              <label style={{ fontSize: 13, fontWeight: 600, display: 'block', marginBottom: 4 }}>
                Location / Venue
              </label>
              <input
                type="text"
                className="la-input"
                style={{ marginBottom: 16 }}
                placeholder="e.g. Jatni Rural School"
                value={newMissionLocation}
                onChange={e => setNewMissionLocation(e.target.value)}
                required
              />

              <button type="submit" className="btn btn-primary" style={{ width: '100%' }}>
                Publish Mission to Member Feed
              </button>
            </form>
          </div>
        </div>
      )}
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
