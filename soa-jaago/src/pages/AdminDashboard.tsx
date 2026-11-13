import { useState, useEffect } from 'react';
import {
  Home, Rocket, Calendar, Users, CheckSquare, AlertTriangle, Gift, FileWarning,
  ClipboardList, Trophy, BarChart3, Settings, Clock, ShieldAlert, UserCog,
  Search, Upload, RefreshCw
} from 'lucide-react';
import { BarChart, Bar, XAxis, YAxis, ResponsiveContainer, Cell } from 'recharts';
import DashboardLayout from '../components/layout/DashboardLayout';
import type { SidebarItem } from '../components/layout/DashboardLayout';
import { useNavigate } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import LocalAdminManager from '../admin/LocalAdminManager';
import { endAdminSession } from '../admin/adminAuth';
import {
  GLOBAL_STATS, ACTIVITY_FEED, ENGAGEMENT_TREEMAP, PAGE_ANALYTICS,
  MISSIONS, EVENTS, DEMO_MEMBERS, DONATION_ITEMS, AI_FLAGGED_POSTS,
  LOCAL_ADMIN_REQUESTS, LEGENDS, EIGHT_PILLARS, type Mission
} from '../data/mockData';
import '../components/layout/dashboardShared.css';
import './AdminDashboard.css';

const SIDEBAR_ITEMS: SidebarItem[] = [
  { key: 'overview', label: 'Overview', icon: Home },
  { key: 'missions', label: 'Manage Missions', icon: Rocket },
  { key: 'events', label: 'Hero & Poster Manager', icon: Calendar },
  { key: 'members', label: 'Members & Volunteers', icon: Users },
  { key: 'verify', label: 'Verification Queue', icon: CheckSquare, badge: 14 },
  { key: 'sos', label: 'JAAGO SOS Control', icon: AlertTriangle },
  { key: 'donations', label: 'Donations Management', icon: Gift },
  { key: 'flagged', label: 'AI-Flagged Content', icon: FileWarning, badge: 2 },
  { key: 'local-admins', label: 'Local Admins', icon: UserCog },
  { key: 'local-requests', label: 'Local Admin Requests', icon: ClipboardList, badge: 3 },
  { key: 'hall-of-fame', label: 'Hall of Fame Generator', icon: Trophy },
  { key: 'analytics', label: 'Analytics', icon: BarChart3 },
  { key: 'settings', label: 'Platform Settings', icon: Settings },
];

const KPI_CARDS = [
  { label: 'Total Members', value: GLOBAL_STATS.totalMembers, trend: '▲ +23 this month', color: '#2563eb', icon: Users },
  { label: 'Active Missions', value: GLOBAL_STATS.activeMissions, trend: '🔐 3 pending verification', color: '#f97316', icon: Rocket },
  { label: 'Events Conducted', value: GLOBAL_STATS.eventsConducted, trend: '▲ +12 this month', color: '#22c55e', icon: Calendar },
  { label: 'Volunteer Hours', value: GLOBAL_STATS.volunteerHoursLogged.toLocaleString(), trend: '▲ +18% this month', color: '#06b6d4', icon: Clock },
  { label: 'Items Donated', value: `${GLOBAL_STATS.itemsDonated}+`, trend: '▲ +230 this month', color: '#8b5cf6', icon: Gift },
];

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const heatmapData: number[][] = DAYS.map((_, d) => {
  const row: number[] = [];
  for (let h = 6; h <= 23; h++) {
    const isEvening = h >= 18 && h <= 22;
    const isWeekend = d >= 5;
    const base = isEvening ? 70 : (h >= 10 && h <= 16 ? 40 : 15);
    row.push(Math.min(100, base + (isWeekend ? 20 : 0) + Math.floor(Math.random() * 25)));
  }
  return row;
});

export default function AdminDashboard() {
  const navigate = useNavigate();
  const { isLoggedIn, login, logout, approvals, approveRequest, rejectRequest, sos, toggleSOS, setEventLive } = useApp();
  const [activeKey, setActiveKey] = useState('overview');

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
  const [flaggedPosts, setFlaggedPosts] = useState(AI_FLAGGED_POSTS);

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
      score: 30,
    };
    setAdminMissions([newM, ...adminMissions]);
    setShowAddMissionModal(false);
    setNewMissionTitle('');
    alert(`✅ Mission "${newM.title}" published live across SOA JAAGO!`);
  };

  return (
    <DashboardLayout
      sidebarItems={SIDEBAR_ITEMS}
      activeKey={activeKey}
      onNavChange={setActiveKey}
      brandLabel="SOA JAAGO"
      brandSub="MAIN ADMIN"
      onLogout={() => {
        endAdminSession();
        logout();
        navigate('/login');
      }}
    >
      <div className="admin-dash">
        {/* ===================== TAB: OVERVIEW ===================== */}
        {activeKey === 'overview' && (
          <>
            <div className="ad-header">
              <div>
                <h1 className="ad-heading">Overview</h1>
                <p className="ad-sub">Track impact, manage activities, and keep JAAGO growing.</p>
              </div>
              <div className="ad-month">📅 Oct 2026</div>
            </div>

            {/* KPI Row */}
            <div className="ad-kpis">
              {KPI_CARDS.map(k => {
                const Icon = k.icon;
                return (
                  <div key={k.label} className="card ad-kpi">
                    <div className="ad-kpi-icon" style={{ background: `${k.color}15`, color: k.color }}>
                      <Icon size={20} />
                    </div>
                    <span className="ad-kpi-value">{k.value}</span>
                    <span className="ad-kpi-label">{k.label}</span>
                    <span className="ad-kpi-trend">{k.trend}</span>
                  </div>
                );
              })}
            </div>

            {/* Row 2: Verification Queue + SOS */}
            <div className="ad-two-col">
              <div className="card ad-panel">
                <div className="md-card-header">
                  <h3 className="md-card-title">
                    Verification Queue <span className="ad-red-badge">{pendingApprovals.length}</span>
                  </h3>
                  <button className="section-link" onClick={() => setActiveKey('verify')}>
                    View All →
                  </button>
                </div>
                <table className="ad-table">
                  <thead>
                    <tr><th>Type</th><th>Details</th><th>Submitted On</th><th>Actions</th></tr>
                  </thead>
                  <tbody>
                    {pendingApprovals.slice(0, 5).map(a => (
                      <tr key={a.id}>
                        <td><span className="badge badge-upcoming">{a.type}</span></td>
                        <td>
                          <strong>{a.title}</strong><br />
                          <small style={{ color: '#94a3b8' }}>{a.details}</small>
                        </td>
                        <td style={{ fontSize: 12, color: '#64748b' }}>{a.submittedOn}</td>
                        <td className="ad-actions">
                          <button className="btn btn-success btn-sm" onClick={() => approveRequest(a.id)}>✓</button>
                          <button className="btn btn-danger btn-sm" onClick={() => rejectRequest(a.id)}>✗</button>
                        </td>
                      </tr>
                    ))}
                    {pendingApprovals.length === 0 && (
                      <tr><td colSpan={4} style={{ textAlign: 'center', color: '#94a3b8', padding: 20 }}>All requests verified!</td></tr>
                    )}
                  </tbody>
                </table>
              </div>

              <div className="card ad-panel">
                <div className="md-card-header">
                  <h3 className="md-card-title">JAAGO SOS Control</h3>
                  <button className="section-link" onClick={() => setActiveKey('sos')}>
                    View SOS History →
                  </button>
                </div>
                <div className="ad-sos-toggle">
                  <span>Emergency SOS:</span>
                  <label className="ad-switch">
                    <input type="checkbox" checked={sos.active} onChange={toggleSOS} />
                    <span className="ad-slider"></span>
                  </label>
                  <span style={{ color: sos.active ? '#22c55e' : '#94a3b8', fontWeight: 600 }}>
                    {sos.active ? 'ON (ACTIVE)' : 'OFF'}
                  </span>
                </div>
                <select className="ad-select" value={sosType} onChange={e => setSosType(e.target.value)}>
                  <option>Blood Emergency</option>
                  <option>Disaster Relief</option>
                  <option>Medical Emergency</option>
                  <option>Security Alert</option>
                </select>
                <textarea
                  className="ad-textarea"
                  placeholder="Emergency broadcast message..."
                  maxLength={300}
                  value={sosMsg}
                  onChange={e => setSosMsg(e.target.value)}
                />
                <span style={{ fontSize: 11, color: '#94a3b8' }}>{sosMsg.length}/300</span>
                <button
                  className="btn btn-primary"
                  style={{ width: '100%', marginTop: 8 }}
                  onClick={() => alert(`⚡ Emergency beacon activated: ${sosType} broadcast to 800+ volunteers!`)}
                >
                  ⚡ Activate SOS Broadcast →
                </button>
                <div className="ad-sos-last">
                  <small>
                    Active Beacon: <strong>{sos.message}</strong> — {sos.respondedCount} volunteers mobilized
                  </small>
                </div>
              </div>
            </div>

            {/* Row 3: Engagement + Page Analytics */}
            <div className="ad-two-col">
              <div className="card ad-panel">
                <h3 className="md-card-title">Activity Engagement Breakdown</h3>
                <p className="section-subtitle" style={{ marginBottom: 16 }}>
                  Participant distribution across different activity categories.
                </p>
                <div className="ad-treemap">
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
                <h3 className="md-card-title">Page & Feature Analytics</h3>
                <p className="section-subtitle" style={{ marginBottom: 16 }}>
                  Most visited pages and platform features.
                </p>
                <ResponsiveContainer width="100%" height={280}>
                  <BarChart data={PAGE_ANALYTICS} layout="vertical" margin={{ left: 20 }}>
                    <XAxis type="number" hide />
                    <YAxis type="category" dataKey="name" tick={{ fontSize: 12 }} width={130} />
                    <Bar dataKey="views" radius={[0, 4, 4, 0]}>
                      {PAGE_ANALYTICS.map((_, i) => (
                        <Cell key={i} fill="#2563eb" />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Row 4: Heatmap + Activity Feed */}
            <div className="ad-two-col">
              <div className="card ad-panel">
                <h3 className="md-card-title">User Engagement Heatmap</h3>
                <p className="section-subtitle" style={{ marginBottom: 16 }}>
                  When are students most active?
                </p>
                <div className="ad-heatmap">
                  <div className="ad-heatmap-row ad-heatmap-header">
                    <span></span>
                    {Array.from({ length: 18 }, (_, i) => (
                      <span key={i}>{i + 6}</span>
                    ))}
                  </div>
                  {DAYS.map((day, d) => (
                    <div key={day} className="ad-heatmap-row">
                      <span className="ad-heatmap-label">{day}</span>
                      {heatmapData[d].map((val, h) => (
                        <span
                          key={h}
                          className="ad-heatmap-cell"
                          style={{ background: `rgba(37, 99, 235, ${val / 100})` }}
                          title={`${day} ${h + 6}:00 — ${val}%`}
                        />
                      ))}
                    </div>
                  ))}
                </div>
                <div className="ad-heatmap-legend">
                  <span>Low Activity</span>
                  <div className="ad-heatmap-scale" />
                  <span>High Activity</span>
                </div>
              </div>

              <div className="card ad-panel">
                <div className="md-card-header">
                  <h3 className="md-card-title">Recent Activity Feed</h3>
                  <a href="#" className="section-link">View All Activity →</a>
                </div>
                <div className="ad-feed">
                  {ACTIVITY_FEED.map(a => (
                    <div key={a.id} className="ad-feed-item">
                      <span className="ad-feed-dot" style={{ background: a.color }} />
                      <div>
                        <p className="ad-feed-text">{a.text}</p>
                        <small className="ad-feed-meta">{a.meta}</small>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Row 5: Quick Actions */}
            <div className="card ad-quick">
              <h3 className="md-card-title">
                ⚡ Quick Actions <span style={{ fontWeight: 400, fontSize: 13, color: '#94a3b8' }}>— Common admin tasks for faster management.</span>
              </h3>
              <div className="ad-quick-btns">
                <button className="btn btn-primary" onClick={() => setShowAddMissionModal(true)}>+ Create Mission</button>
                <button className="btn btn-primary" onClick={() => setActiveKey('events')}>Manage Hero Posters</button>
                <button className="btn" style={{ background: '#f97316', color: 'white' }} onClick={() => setActiveKey('local-requests')}>Review Local Requests</button>
                <button className="btn btn-success" onClick={() => alert('Batch certificates generated for all completed drives!')}>Generate Certificates</button>
                <button className="btn btn-outline" onClick={() => alert('Exporting NAAC Criterion 3.6 Extension Activities Report (PDF)...')}>Export NAAC Report</button>
              </div>
            </div>
          </>
        )}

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
              <button className="btn btn-primary" onClick={() => alert('Select a new high-resolution poster image to upload...')}>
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
                          alert(`Pinned "${e.title}" as LIVE on the Landing Page!`);
                        }}
                      >
                        {e.status === 'LIVE' ? 'Currently LIVE' : 'Set as LIVE 🟢'}
                      </button>
                      <button
                        className="btn btn-outline btn-sm"
                        onClick={() => alert(`Editing event details for ${e.title}...`)}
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
                <p>View verified volunteer hours, badge tier credentials, and contact records.</p>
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
                    <th>Role & Organization</th>
                    <th>Badge Tier</th>
                    <th>Verified Hours</th>
                    <th>Points</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {DEMO_MEMBERS.map(m => (
                    <tr key={m.id}>
                      <td style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                        <img src={m.avatar} alt={m.name} style={{ width: 36, height: 36, borderRadius: '50%', objectFit: 'cover' }} />
                        <div>
                          <strong>{m.name}</strong>
                          <p style={{ fontSize: 11, color: '#64748b' }}>{m.email}</p>
                        </div>
                      </td>
                      <td>{m.profession} · {m.area || m.college || 'Odisha'}</td>
                      <td><span className="badge badge-approved">🎯 {m.badge}</span></td>
                      <td><strong>{m.verifiedHours} hrs</strong></td>
                      <td><strong>{m.score} pts</strong></td>
                      <td>
                        <button
                          className="btn btn-primary btn-sm"
                          onClick={() => alert(`Promoted ${m.name} to Mission Team Leader! +50 bonus points.`)}
                        >
                          Promote Leader
                        </button>
                      </td>
                    </tr>
                  ))}
                  <tr>
                    <td style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                      <div style={{ width: 36, height: 36, borderRadius: '50%', background: '#2563eb', color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700 }}>
                        SP
                      </div>
                      <div>
                        <strong>Sneha Patnaik</strong>
                        <p style={{ fontSize: 11, color: '#64748b' }}>sneha@soa.ac.in</p>
                      </div>
                    </td>
                    <td>Student · SOA ITER (CSE)</td>
                    <td><span className="badge badge-live">🌟 Awakened</span></td>
                    <td><strong>94 hrs</strong></td>
                    <td><strong>640 pts</strong></td>
                    <td>
                      <button className="btn btn-outline btn-sm">View Profile</button>
                    </td>
                  </tr>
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
                  alert('✅ Approved all pending submissions in bulk!');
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
                      alert('🚨 Universal Emergency Beacon dispatched across all active platform banners!');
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
                          onClick={() => alert(`Donation by ${d.donorName} marked verified! +${d.points} points awarded.`)}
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
                <h2>AI-Flagged & Community-Reported Moderation Queue</h2>
                <p>Posts flagged by Perspective API / Gemini Flash or reported by 3+ members automatically route here.</p>
              </div>
            </div>

            <div className="card ad-panel">
              <table className="ad-table">
                <thead>
                  <tr>
                    <th>Author</th>
                    <th>Content Snippet</th>
                    <th>AI Flag Reason</th>
                    <th>Toxicity Score</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {flaggedPosts.map(f => (
                    <tr key={f.id}>
                      <td><strong>{f.author}</strong></td>
                      <td><em>"{f.content}"</em></td>
                      <td><span className="badge badge-rejected">{f.flagReason}</span></td>
                      <td><strong>{(f.score * 100).toFixed(0)}%</strong></td>
                      <td className="ad-actions">
                        <button
                          className="btn btn-outline btn-sm"
                          onClick={() => {
                            setFlaggedPosts(prev => prev.filter(x => x.id !== f.id));
                            alert('Post approved & unhidden in community feed.');
                          }}
                        >
                          Approve
                        </button>
                        <button
                          className="btn btn-danger btn-sm"
                          onClick={() => {
                            setFlaggedPosts(prev => prev.filter(x => x.id !== f.id));
                            alert(`Post deleted permanently. User ${f.author} issued a 24-hour timeout.`);
                          }}
                        >
                          Remove & Mute
                        </button>
                      </td>
                    </tr>
                  ))}
                  {flaggedPosts.length === 0 && (
                    <tr>
                      <td colSpan={5} style={{ textAlign: 'center', padding: 24, color: '#94a3b8' }}>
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
                                alert(`Approved poster request for ${r.title}!`);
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
                onClick={() => alert('Simulating annual reset: Archived 2024-25 cohort to All-Time Legends.')}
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
                          <p style={{ fontSize: 11, color: '#64748b' }}>{l.org} · {l.score} pts ({l.hours} hrs)</p>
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
                  • Minimum 900+ JAAGO Score in current academic year.<br />
                  • Minimum 300+ Verified Volunteer Service Hours.<br />
                  • Leadership in at least 3 distinct pillars.<br />
                  • Peer recommendation & Faculty Advisory endorsement.
                </p>
                <button
                  className="btn btn-primary"
                  style={{ width: '100%', marginTop: 24 }}
                  onClick={() => alert('Nomination ballot opened for next month!')}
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
        {activeKey === 'local-admins' && <LocalAdminManager />}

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
                onClick={() => alert(`Platform policy updated: Exam season freeze saved (Resume: ${freezeDate}).`)}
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
    </DashboardLayout>
  );
}
