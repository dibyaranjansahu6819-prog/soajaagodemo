import { useState, useEffect } from 'react';
import {
  Home, Rocket, Calendar, MessageSquare, AlertTriangle, FileText, Trophy,
  Gift, Map as MapIcon, Settings, CheckCircle2, Award,
  Download, Search, ShieldAlert
} from 'lucide-react';
import { RadarChart, PolarGrid, PolarAngleAxis, Radar, ResponsiveContainer } from 'recharts';
import DashboardLayout from '../components/layout/DashboardLayout';
import type { SidebarItem } from '../components/layout/DashboardLayout';
import { useApp } from '../context/AppContext';
import {
  DEMO_MEMBERS, RECENT_MEMBER_MISSIONS, UPCOMING_FOR_YOU, getNextBadge,
  EIGHT_PILLARS, BADGE_TIERS, MISSIONS, EVENTS, VOICES_POSTS,
  RIDDLE_OF_THE_DAY, MEMBER_CERTIFICATES, DONATION_ITEMS, SCORE_BREAKDOWN,
  type Mission, type VoicesPost
} from '../data/mockData';
import './MemberDashboard.css';

const SIDEBAR_ITEMS: SidebarItem[] = [
  { key: 'overview', label: 'Dashboard', icon: Home },
  { key: 'missions', label: 'Missions', icon: Rocket },
  { key: 'events', label: 'Events & Activities', icon: Calendar },
  { key: 'voices', label: 'Jaago Voices', icon: MessageSquare },
  { key: 'sos', label: 'JAAGO SOS', icon: AlertTriangle, badge: '!' },
  { key: 'certificates', label: 'My Certificates', icon: FileText },
  { key: 'leaderboard', label: 'Leaderboard', icon: Trophy },
  { key: 'donate', label: 'Donate Items', icon: Gift },
  { key: 'map', label: 'Impact Map', icon: MapIcon },
  { key: 'settings', label: 'Settings', icon: Settings },
];

export default function MemberDashboard() {
  const { isLoggedIn, login, examFreeze, sos } = useApp();
  const [activeKey, setActiveKey] = useState('overview');
  const [showFreeze, setShowFreeze] = useState(true);

  // Modals & State
  const [showBadgesModal, setShowBadgesModal] = useState(false);
  const [showBreakdownModal, setShowBreakdownModal] = useState(false);
  const [showLogHoursModal, setShowLogHoursModal] = useState(false);
  const [showShareModal, setShowShareModal] = useState(false);

  // Dynamic user state
  const [member, setMember] = useState(DEMO_MEMBERS[0]);
  const [missionsList, setMissionsList] = useState<Mission[]>(MISSIONS);
  const [voicesList, setVoicesList] = useState<VoicesPost[]>(VOICES_POSTS);
  const [donationsList, setDonationsList] = useState(DONATION_ITEMS);
  const [sosResponded, setSosResponded] = useState(false);

  // Riddle state
  const [riddleAnswer, setRiddleAnswer] = useState('');
  const [riddleStatus, setRiddleStatus] = useState<'unsolved' | 'correct' | 'wrong'>('unsolved');
  const [riddleShowHint, setRiddleShowHint] = useState(false);

  // New Voice post state
  const [newPostTitle, setNewPostTitle] = useState('');
  const [newPostContent, setNewPostContent] = useState('');
  const [newPostPillar, setNewPostPillar] = useState('Education');
  const [postModerating, setPostModerating] = useState(false);

  // Log hours state
  const [logMissionName, setLogMissionName] = useState('Teach & Mentor — Sundarpada');
  const [logHours, setLogHours] = useState('3');
  const [logDate, setLogDate] = useState('2026-10-20');
  const [logToast, setLogToast] = useState('');

  // Donation form state
  const [donateType, setDonateType] = useState<'Old Books' | 'Clothes' | 'School Bags' | 'Saplings'>('Old Books');
  const [donateQty, setDonateQty] = useState('5');
  const [donateLocation, setDonateLocation] = useState('ITER Campus Desk');

  // Mission search & filter
  const [missionFilter, setMissionFilter] = useState<'All' | 'Ongoing' | 'Upcoming' | 'Completed'>('All');
  const [missionSearch, setMissionSearch] = useState('');

  // Settings profile form
  const [profileBio, setProfileBio] = useState('Passionate about social transformation and grassroots education in Odisha.');
  const [profileBloodGroup, setProfileBloodGroup] = useState('O+');
  const [profileSkills, setProfileSkills] = useState('Teaching, Mathematics, Tree Plantation, Youth Organizing');
  const [settingsSavedToast, setSettingsSavedToast] = useState(false);

  useEffect(() => {
    if (!isLoggedIn) login('member');
  }, [isLoggedIn, login]);

  const nextBadge = getNextBadge(member.score);
  const scorePercent = Math.min(100, (member.score / 500) * 100);
  const progressToNext = nextBadge ? ((member.score - 300) / (500 - 300)) * 100 : 100;

  const radarData = EIGHT_PILLARS.map(p => ({
    pillar: p.length > 14 ? p.split(' ').slice(0, 2).join(' ') : p,
    fullName: p,
    value: member.pillarScores[p] || 0,
  }));

  // Riddle check
  const handleRiddleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (riddleAnswer.trim().toLowerCase() === RIDDLE_OF_THE_DAY.answer.toLowerCase()) {
      setRiddleStatus('correct');
      setMember(prev => ({ ...prev, score: prev.score + RIDDLE_OF_THE_DAY.points }));
    } else {
      setRiddleStatus('wrong');
    }
  };

  // Join Mission
  const handleJoinMission = (missionId: string) => {
    setMissionsList(prev =>
      prev.map(m => {
        if (m.id === missionId) {
          return {
            ...m,
            volunteers: { ...m.volunteers, current: m.volunteers.current + 1 },
          };
        }
        return m;
      })
    );
    setMember(prev => ({
      ...prev,
      score: prev.score + 25,
      missionsCompleted: prev.missionsCompleted + 1,
    }));
    alert('🎉 You successfully registered for this mission! +25 JAAGO Score awarded.');
  };

  // Upvote/Downvote voice post
  const handleVote = (id: string, delta: number) => {
    setVoicesList(prev =>
      prev.map(p => (p.id === id ? { ...p, upvotes: p.upvotes + delta } : p))
    );
  };

  // Submit new Voices post with simulated AI check
  const handleCreatePost = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPostTitle.trim() || !newPostContent.trim()) return;

    setPostModerating(true);
    setTimeout(() => {
      setPostModerating(false);
      const newPost: VoicesPost = {
        id: `v-${Date.now()}`,
        author: member.name,
        avatar: member.avatar,
        org: 'SOA ITER Member',
        badge: member.badge,
        pillar: newPostPillar,
        flair: `💡 ${newPostPillar}`,
        title: newPostTitle,
        excerpt: newPostContent,
        upvotes: 1,
        replies: 0,
        views: 1,
        timeAgo: 'Just now',
      };
      setVoicesList([newPost, ...voicesList]);
      setNewPostTitle('');
      setNewPostContent('');
      setMember(prev => ({ ...prev, score: prev.score + 20 }));
      alert('✅ Post verified by AI guidelines & published live! +20 Points earned.');
    }, 1500);
  };

  // Log Hours Submission
  const handleLogHoursSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const hrs = parseInt(logHours, 10) || 1;
    setMember(prev => ({
      ...prev,
      verifiedHours: prev.verifiedHours + hrs,
      score: prev.score + hrs * 5,
    }));
    setShowLogHoursModal(false);
    setLogToast(`✅ Successfully logged ${hrs} hours! +${hrs * 5} points submitted for verification.`);
    setTimeout(() => setLogToast(''), 5000);
  };

  // Log Donation
  const handleDonateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const newRecord = {
      id: `dn-${Date.now()}`,
      donorName: member.name,
      itemType: donateType,
      quantity: parseInt(donateQty, 10) || 1,
      dropOffLocation: donateLocation,
      status: 'Pending' as const,
      date: 'Today',
      points: 15,
    };
    setDonationsList([newRecord, ...donationsList]);
    setMember(prev => ({ ...prev, score: prev.score + 15 }));
    alert(`🎉 Thank you for donating ${donateQty} ${donateType}! +15 JAAGO Score awarded.`);
  };

  // Save Settings
  const handleSaveSettings = (e: React.FormEvent) => {
    e.preventDefault();
    setSettingsSavedToast(true);
    setTimeout(() => setSettingsSavedToast(false), 4000);
  };

  return (
    <DashboardLayout
      sidebarItems={SIDEBAR_ITEMS}
      activeKey={activeKey}
      onNavChange={setActiveKey}
      brandLabel="SOA JAAGO"
      brandSub="MEMBER PORTAL"
    >
      <div className="member-dash">
        {/* Global Toast */}
        {logToast && <div className="md-global-toast">{logToast}</div>}

        {/* ===================== TAB: OVERVIEW ===================== */}
        {activeKey === 'overview' && (
          <>
            {/* Welcome Banner */}
            <div className="md-welcome">
              <div className="md-welcome__text">
                <span className="md-welcome__label">GOOD TO SEE YOU AGAIN,</span>
                <h1 className="md-welcome__heading">Welcome back, {member.name.split(' ')[0]}! 👋</h1>
                <p className="md-welcome__quote">
                  <span className="md-welcome__line"></span>
                  Small acts of care create lasting change.
                </p>
                <div className="md-quick-actions">
                  <button className="btn btn-sm btn-secondary" onClick={() => setShowLogHoursModal(true)}>
                    ⏱️ Log Hours
                  </button>
                  <button className="btn btn-sm btn-secondary" onClick={() => setActiveKey('missions')}>
                    🚀 Join a Mission
                  </button>
                  <button className="btn btn-sm btn-secondary" onClick={() => setActiveKey('donate')}>
                    🎁 Donate Items
                  </button>
                  <button className="btn btn-sm btn-secondary" onClick={() => setShowBadgesModal(true)}>
                    🏅 My Badges
                  </button>
                </div>
              </div>
              <div className="md-welcome__art">🌍🤝🌱</div>
            </div>

            {/* Exam Freeze */}
            {examFreeze.active && showFreeze && (
              <div className="md-freeze">
                <span>📚 <strong>Exam Season Active</strong> — JAAGO activities are paused. Your streak is safe! Focus on your exams.</span>
                <span className="md-freeze__date">Resume date: {examFreeze.resumeDate}</span>
                <button className="md-freeze__close" onClick={() => setShowFreeze(false)}>✕</button>
              </div>
            )}

            {/* Row 1: Score + Mission Record + Impact */}
            <div className="md-row3">
              {/* JAAGO Score */}
              <div className="card md-score-card">
                <div className="md-card-header">
                  <h3 className="md-card-title">JAAGO Score</h3>
                  <button className="section-link" onClick={() => setShowBreakdownModal(true)}>
                    View Breakdown →
                  </button>
                </div>
                <div className="md-score-body">
                  <div className="md-score-ring-wrap">
                    <svg viewBox="0 0 160 160" className="md-score-ring">
                      <circle cx="80" cy="80" r="70" fill="none" stroke="#e2e8f0" strokeWidth="10" />
                      <circle
                        cx="80"
                        cy="80"
                        r="70"
                        fill="none"
                        stroke="#2563eb"
                        strokeWidth="10"
                        strokeDasharray={`${scorePercent * 4.4} ${440 - scorePercent * 4.4}`}
                        strokeDashoffset="110"
                        strokeLinecap="round"
                      />
                    </svg>
                    <div className="md-score-center">
                      <span className="md-score-num">{member.score}</span>
                      <span className="md-score-denom">/ 500</span>
                    </div>
                  </div>
                  <div className="md-score-info">
                    <span className="badge badge-live" style={{ marginBottom: 12 }}>
                      🎯 {member.badge}
                    </span>
                    <div className="md-score-stat">🔥 <strong>{member.streak} weeks</strong> active streak</div>
                    <div className="md-score-stat">🏆 <strong>#{member.rank}</strong> on Campus</div>
                    <div className="md-score-stat" style={{ color: '#22c55e' }}>
                      ↑ <strong>+{member.weeklyPoints} pts</strong> this week
                    </div>
                  </div>
                </div>
                {nextBadge && (
                  <div className="md-next-badge">
                    <span>
                      {nextBadge.pointsNeeded} pts to next badge: <strong>{nextBadge.tier} {nextBadge.emoji}</strong>
                    </span>
                    <div className="md-progress-bar">
                      <div className="md-progress-fill" style={{ width: `${Math.min(100, progressToNext)}%` }} />
                    </div>
                  </div>
                )}
              </div>

              {/* Mission Record */}
              <div className="card md-mission-card">
                <div className="md-card-header">
                  <h3 className="md-card-title">Mission Record Summary</h3>
                  <button className="section-link" onClick={() => setActiveKey('missions')}>
                    View All →
                  </button>
                </div>
                <div className="md-mission-stats">
                  <div className="md-mission-stat">
                    <span className="md-stat-num">{member.missionsCompleted}</span>
                    <span>Missions Completed</span>
                  </div>
                  <div className="md-mission-stat">
                    <span className="md-stat-num">{member.verifiedHours}</span>
                    <span>Verified Hours</span>
                  </div>
                  <div className="md-mission-stat">
                    <span className="md-stat-num">{member.pillarBreakdown.Education}</span>
                    <span>Education</span>
                  </div>
                </div>
                <div className="md-mission-mini">
                  <span style={{ color: '#22c55e' }}>🌱 {member.pillarBreakdown.Environment} Environment</span>
                  <span style={{ color: '#f97316' }}>🆘 {member.pillarBreakdown.Relief} Relief</span>
                  <span style={{ color: '#8b5cf6' }}>📢 {member.pillarBreakdown.Awareness} Awareness</span>
                </div>
                <button
                  className="btn btn-outline btn-sm"
                  style={{ marginTop: 16, width: '100%' }}
                  onClick={() => alert(`📥 Downloading verified JAAGO Service Transcript for ${member.name}... (PDF generated)`)}
                >
                  📥 Download JAAGO Record
                </button>
              </div>

              {/* Impact Contribution */}
              <div className="card md-impact-card">
                <h3 className="md-card-title">Impact Contribution</h3>
                <div className="md-impact-grid">
                  <div className="md-impact-item">
                    <span className="md-impact-num" style={{ color: '#2563eb' }}>{member.childrenReached}</span>
                    <span>Children Reached</span>
                  </div>
                  <div className="md-impact-item">
                    <span className="md-impact-num" style={{ color: '#22c55e' }}>{member.treesPlanted}</span>
                    <span>Trees Planted</span>
                  </div>
                  <div className="md-impact-item">
                    <span className="md-impact-num" style={{ color: '#f97316' }}>{member.teachingSessions}</span>
                    <span>Teaching Sessions</span>
                  </div>
                  <div className="md-impact-item">
                    <span className="md-impact-num" style={{ color: '#ef4444' }}>{member.bloodDonations}</span>
                    <span>Blood Donations</span>
                  </div>
                </div>
              </div>
            </div>

            {/* Riddle of the Day (Architecture 7.9) */}
            <div className="card md-riddle-card">
              <div className="md-riddle-header">
                <div className="md-riddle-title-wrap">
                  <span className="md-riddle-tag">🧠 Riddle of the Day</span>
                  <span className="md-riddle-points">+10 Points</span>
                </div>
                <button className="md-riddle-hint-btn" onClick={() => setRiddleShowHint(!riddleShowHint)}>
                  💡 {riddleShowHint ? 'Hide Hint' : 'Need a Hint?'}
                </button>
              </div>
              <p className="md-riddle-question">"{RIDDLE_OF_THE_DAY.question}"</p>
              {riddleShowHint && <p className="md-riddle-hint">Hint: {RIDDLE_OF_THE_DAY.hint}</p>}

              {riddleStatus === 'unsolved' && (
                <form className="md-riddle-form" onSubmit={handleRiddleSubmit}>
                  <input
                    type="text"
                    className="la-input md-riddle-input"
                    placeholder="Type your answer here (one word)..."
                    value={riddleAnswer}
                    onChange={e => setRiddleAnswer(e.target.value)}
                  />
                  <button type="submit" className="btn btn-primary btn-sm">
                    Submit Answer →
                  </button>
                </form>
              )}

              {riddleStatus === 'correct' && (
                <div className="md-riddle-success">
                  <CheckCircle2 size={18} color="#22c55e" />
                  <span>
                    🎉 Brilliant! The answer is <strong>"Echo"</strong>. +10 JAAGO Score awarded to your profile!
                  </span>
                </div>
              )}

              {riddleStatus === 'wrong' && (
                <div className="md-riddle-wrong">
                  <span>😅 Not quite! Try again, or click 'Need a Hint?' above.</span>
                  <button className="btn btn-sm btn-outline" onClick={() => setRiddleStatus('unsolved')}>
                    Try Again
                  </button>
                </div>
              )}
            </div>

            {/* Row 2: Action cards */}
            <div className="md-actions-row">
              <div className="card md-action-card" onClick={() => setShowBadgesModal(true)}>
                <span className="md-action-icon">🏅</span>
                <div>
                  <strong>View All Badges →</strong>
                  <span>See all 7 badge tiers and progress toward Ashtanga Karmayogi.</span>
                </div>
              </div>
              <div className="card md-action-card" onClick={() => setShowShareModal(true)}>
                <span className="md-action-icon">📸</span>
                <div>
                  <strong>Share to Instagram Story →</strong>
                  <span>Generate your personalized Impact Card with verified hours!</span>
                </div>
              </div>
            </div>

            {/* Row 3: Recent + Upcoming */}
            <div className="md-two-col">
              <div className="card md-recent">
                <div className="md-card-header">
                  <h3 className="md-card-title">Recent Missions</h3>
                  <button className="section-link" onClick={() => setActiveKey('missions')}>
                    View All →
                  </button>
                </div>
                {RECENT_MEMBER_MISSIONS.map(m => (
                  <div key={m.id} className="md-mission-item">
                    <img src={m.image} alt={m.title} className="md-mission-thumb" />
                    <div className="md-mission-info">
                      <strong>{m.title}</strong>
                      <div className="md-mission-meta">
                        <span className="badge badge-live" style={{ fontSize: 11 }}>✓ {m.status}</span>
                        <span>{m.date}</span>
                        <span>{m.hours} hrs</span>
                        <span style={{ color: '#22c55e', fontWeight: 600 }}>+{m.score} Score</span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              <div className="card md-upcoming">
                <div className="md-card-header">
                  <h3 className="md-card-title">Upcoming For You</h3>
                  <button className="section-link" onClick={() => setActiveKey('missions')}>
                    View All →
                  </button>
                </div>
                {UPCOMING_FOR_YOU.map(u => (
                  <div key={u.id} className="md-mission-item">
                    <img src={u.image} alt={u.title} className="md-mission-thumb" />
                    <div className="md-mission-info">
                      <strong>{u.title}</strong>
                      <div className="md-mission-meta">
                        <span className="badge badge-upcoming" style={{ fontSize: 11 }}>{u.pillar}</span>
                        <span>{u.date}</span>
                        {u.volunteers && <span>{u.volunteers.current}/{u.volunteers.total} joined</span>}
                      </div>
                      <button
                        className="btn btn-primary btn-sm"
                        style={{ marginTop: 6 }}
                        onClick={() => {
                          setMember(p => ({ ...p, score: p.score + 25 }));
                          alert(`Joined "${u.title}"! +25 points awarded.`);
                        }}
                      >
                        {u.action}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Row 4: Radar Chart */}
            <div className="card md-radar">
              <div className="md-card-header">
                <div>
                  <h3 className="md-card-title">Your 8-Pillar Balance</h3>
                  <p className="section-subtitle">Explore new pillars to earn the Ashtanga Karmayogi badge.</p>
                </div>
              </div>
              <div className="md-radar-wrap">
                <ResponsiveContainer width="100%" height={400}>
                  <RadarChart data={radarData} cx="50%" cy="50%" outerRadius="70%">
                    <PolarGrid stroke="#e2e8f0" />
                    <PolarAngleAxis dataKey="pillar" tick={{ fontSize: 11, fill: '#475569' }} />
                    <Radar name="Score" dataKey="value" stroke="#2563eb" fill="#2563eb" fillOpacity={0.25} strokeWidth={2} />
                  </RadarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </>
        )}

        {/* ===================== TAB: MISSIONS ===================== */}
        {activeKey === 'missions' && (
          <div className="md-subview">
            <div className="md-subview-header">
              <div>
                <h2>Active Missions & Initiatives</h2>
                <p>Join missions led by students, faculty, and local changemakers across Odisha.</p>
              </div>
              <button className="btn btn-primary btn-sm" onClick={() => setShowLogHoursModal(true)}>
                + Log Outside Service Hours
              </button>
            </div>

            {/* Filter and Search */}
            <div className="md-subview-controls">
              <div className="md-filter-pills">
                {(['All', 'Ongoing', 'Upcoming', 'Completed'] as const).map(tab => (
                  <button
                    key={tab}
                    className={`ev-tab${missionFilter === tab ? ' active' : ''}`}
                    onClick={() => setMissionFilter(tab)}
                  >
                    {tab}
                  </button>
                ))}
              </div>
              <div className="topbar-search" style={{ maxWidth: 260 }}>
                <Search size={15} color="#94a3b8" />
                <input
                  placeholder="Search missions..."
                  value={missionSearch}
                  onChange={e => setMissionSearch(e.target.value)}
                />
              </div>
            </div>

            {/* Grid */}
            <div className="missions-sec__grid">
              {missionsList
                .filter(m => missionFilter === 'All' || m.status === missionFilter)
                .filter(m => m.title.toLowerCase().includes(missionSearch.toLowerCase()) || m.pillar.toLowerCase().includes(missionSearch.toLowerCase()))
                .map(m => (
                  <div key={m.id} className="missions-sec__card card">
                    <div className="missions-sec__img-wrap">
                      <img src={m.image} alt={m.title} className="missions-sec__img" />
                      <span className="missions-sec__pillar" style={{ background: '#2563eb' }}>{m.pillar}</span>
                      <span className="missions-sec__status">● {m.status}</span>
                    </div>
                    <div className="missions-sec__body">
                      <h3 className="missions-sec__title">{m.title}</h3>
                      <p style={{ fontSize: 13, color: '#64748b', marginBottom: 12 }}>{m.description}</p>
                      <div className="missions-sec__meta">
                        <span>📍 {m.location}</span>
                        <span>📅 {m.startDate} – {m.endDate}</span>
                      </div>
                      <div className="missions-sec__progress">
                        <div className="missions-sec__progress-info">
                          <span>{m.volunteers.current}/{m.volunteers.total} volunteers</span>
                          <span>{Math.round((m.volunteers.current / m.volunteers.total) * 100)}%</span>
                        </div>
                        <div className="missions-sec__bar">
                          <div
                            className="missions-sec__bar-fill"
                            style={{ width: `${Math.min(100, (m.volunteers.current / m.volunteers.total) * 100)}%` }}
                          />
                        </div>
                      </div>
                      <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
                        <button
                          className="btn btn-primary missions-sec__join"
                          style={{ flex: 1 }}
                          onClick={() => handleJoinMission(m.id)}
                        >
                          Join Mission (+{m.score} pts)
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
            </div>
          </div>
        )}

        {/* ===================== TAB: EVENTS ===================== */}
        {activeKey === 'events' && (
          <div className="md-subview">
            <div className="md-subview-header">
              <div>
                <h2>Events, Competitions & Drives</h2>
                <p>Register for on-campus drives, awareness rallies, quizzes, and workshops.</p>
              </div>
            </div>

            <div className="ev-grid">
              {EVENTS.map(e => (
                <div key={e.id} className="card ev-card">
                  <div className="ev-card-img-wrap">
                    <img src={e.image} alt={e.title} className="ev-card-img" />
                    <span className={`badge badge-${e.status.toLowerCase()} ev-card-badge`}>
                      {e.status === 'LIVE' ? '● LIVE' : e.status}
                    </span>
                  </div>
                  <div className="ev-card-body">
                    <h3>{e.title}</h3>
                    <p style={{ fontSize: 13, color: '#64748b', marginBottom: 8 }}>{e.description}</p>
                    <div className="ev-card-meta">
                      <span>📅 {e.date} ({e.startTime})</span>
                      <span>📍 {e.venue}</span>
                    </div>
                    <button
                      className="btn btn-primary btn-sm"
                      style={{ marginTop: 12, width: '100%' }}
                      onClick={() => {
                        setMember(p => ({ ...p, score: p.score + 30 }));
                        alert(`🎟️ Registered for ${e.title}! You received your Event QR Pass. +30 Points earned.`);
                      }}
                    >
                      Register Now (+30 pts)
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ===================== TAB: JAAGO VOICES ===================== */}
        {activeKey === 'voices' && (
          <div className="md-subview">
            <div className="md-subview-header">
              <div>
                <h2>Jaago Voices — Community Discussion Hub</h2>
                <p>Pitch ideas, debate solutions, and collaborate across organizations & colleges.</p>
              </div>
            </div>

            {/* Create Post Form with 3-Layer AI moderation */}
            <div className="card md-pitch-card">
              <h3>💡 Pitch a Community Initiative</h3>
              <p style={{ fontSize: 13, color: '#64748b', marginBottom: 12 }}>
                Submissions are screened via Google Perspective API & Gemini Flash safety checks before appearing live.
              </p>
              <form onSubmit={handleCreatePost}>
                <input
                  type="text"
                  className="la-input"
                  style={{ marginBottom: 8 }}
                  placeholder="Initiative Title (e.g. Free Laptop Coding Clinic for Slum Children)..."
                  value={newPostTitle}
                  onChange={e => setNewPostTitle(e.target.value)}
                  required
                />
                <textarea
                  className="la-input"
                  style={{ minHeight: 70, marginBottom: 8 }}
                  placeholder="Describe your idea, logistics, timeline, and who you need help from..."
                  value={newPostContent}
                  onChange={e => setNewPostContent(e.target.value)}
                  required
                />
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <select
                    className="ad-select"
                    style={{ width: 180 }}
                    value={newPostPillar}
                    onChange={e => setNewPostPillar(e.target.value)}
                  >
                    {EIGHT_PILLARS.map(p => (
                      <option key={p} value={p}>{p}</option>
                    ))}
                  </select>
                  <button type="submit" className="btn btn-primary btn-sm" disabled={postModerating}>
                    {postModerating ? '🤖 AI Moderating...' : '🚀 Publish Idea (+20 pts)'}
                  </button>
                </div>
              </form>
            </div>

            {/* Voices Feed */}
            <div className="cp-voices" style={{ marginTop: 24 }}>
              {voicesList.map(v => (
                <div key={v.id} className="card cp-voice-card">
                  <div className="cp-vote">
                    <button onClick={() => handleVote(v.id, 1)}>▲</button>
                    <span className="cp-vote-count">{v.upvotes}</span>
                    <button onClick={() => handleVote(v.id, -1)}>▼</button>
                  </div>
                  <div className="cp-voice-body">
                    <div className="cp-voice-header">
                      <img src={v.avatar} alt={v.author} className="cp-voice-avatar" />
                      <div>
                        <span className="cp-voice-author">{v.author}</span>
                        <span className="cp-voice-org">{v.org} · {v.timeAgo}</span>
                      </div>
                      <span className="badge badge-upcoming">{v.flair}</span>
                    </div>
                    <h3 className="cp-voice-title">{v.title}</h3>
                    <p className="cp-voice-excerpt">{v.excerpt}</p>
                    <div className="cp-voice-footer">
                      <span>💬 {v.replies} replies</span>
                      <span>👁️ {v.views} views</span>
                      <button onClick={() => alert('Post link copied to clipboard!')}>📤 Share</button>
                      <button onClick={() => alert('Saved to your bookmarks!')}>🔖 Save</button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ===================== TAB: SOS BEACON ===================== */}
        {activeKey === 'sos' && (
          <div className="md-subview">
            <div className="card md-sos-station">
              <div className="md-sos-header">
                <ShieldAlert size={36} color="#ef4444" />
                <div>
                  <h2 style={{ color: '#ef4444' }}>JAAGO Emergency Beacon Station</h2>
                  <p>Real-time emergency mobilization across Bhubaneswar and SUM Hospital.</p>
                </div>
              </div>

              <div className="md-sos-alert-box">
                <div className="md-sos-badge">🚨 ACTIVE EMERGENCY</div>
                <h3 style={{ fontSize: 20, margin: '8px 0' }}>{sos.type}: {sos.message}</h3>
                <p style={{ color: '#64748b' }}>Location: {sos.location} · Hospital Ward 4</p>
                <div style={{ display: 'flex', alignItems: 'center', gap: 12, margin: '16px 0' }}>
                  <div className="badge badge-live">
                    👥 {sos.respondedCount + (sosResponded ? 1 : 0)} Volunteers Responded
                  </div>
                  <div className="badge badge-upcoming">
                    🩸 Blood Groups Needed: O- / O+ / B-
                  </div>
                </div>

                {!sosResponded ? (
                  <button
                    className="btn btn-danger btn-lg"
                    style={{ width: '100%' }}
                    onClick={() => {
                      setSosResponded(true);
                      setMember(p => ({ ...p, score: p.score + 50 }));
                    }}
                  >
                    🚨 I'm Ready to Respond (+50 Points)
                  </button>
                ) : (
                  <div className="md-sos-confirmed">
                    <CheckCircle2 size={24} color="#22c55e" />
                    <div>
                      <strong>Response Confirmed!</strong>
                      <p>Your contact details & blood group ({profileBloodGroup}) have been transmitted to the SUM Hospital Emergency Coordinator. Please proceed to the coordination desk.</p>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* ===================== TAB: CERTIFICATES ===================== */}
        {activeKey === 'certificates' && (
          <div className="md-subview">
            <div className="md-subview-header">
              <div>
                <h2>My Verified Certificates</h2>
                <p>Every certificate is cryptographically signed and QR-verifiable for NAAC/academic credit.</p>
              </div>
            </div>

            <div className="md-certs-grid">
              {MEMBER_CERTIFICATES.map(c => (
                <div key={c.id} className="card md-cert-card">
                  <div className="md-cert-top">
                    <Award size={32} color="#2563eb" />
                    <span className="badge badge-approved">✓ VERIFIED</span>
                  </div>
                  <h3 className="md-cert-title">{c.title}</h3>
                  <div className="md-cert-meta">
                    <p><strong>Hours Credited:</strong> {c.hours} Verified Service Hours</p>
                    <p><strong>Credential ID:</strong> <code>{c.credentialId}</code></p>
                    <p><strong>Issued By:</strong> {c.issuer}</p>
                    <p><strong>Date:</strong> {c.issueDate}</p>
                  </div>
                  <div className="md-cert-qr-row">
                    <div className="md-cert-qr-mini">QR VERIFIED</div>
                    <button
                      className="btn btn-outline btn-sm"
                      onClick={() => alert(`Downloading verified PDF for "${c.title}" (ID: ${c.credentialId})...`)}
                    >
                      <Download size={14} /> Download PDF
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ===================== TAB: LEADERBOARD ===================== */}
        {activeKey === 'leaderboard' && (
          <div className="md-subview">
            <div className="md-subview-header">
              <div>
                <h2>Campus & State Leaderboards</h2>
                <p>Rankings calculated weekly based on verified volunteer hours, missions, and brain sprint duels.</p>
              </div>
            </div>

            <div className="card ad-panel">
              <table className="ad-table">
                <thead>
                  <tr>
                    <th>Rank</th>
                    <th>Member Name</th>
                    <th>Organization / Branch</th>
                    <th>Badge Tier</th>
                    <th>Streak</th>
                    <th>Verified Hours</th>
                    <th>Score</th>
                  </tr>
                </thead>
                <tbody>
                  <tr style={{ background: 'rgba(37,99,235,0.05)' }}>
                    <td><strong>👑 #1</strong></td>
                    <td><strong>Ananya Patnaik</strong></td>
                    <td>SOA ITER (CSE 3rd Year)</td>
                    <td><span className="badge badge-live">🧑‍🏫 Mentor</span></td>
                    <td>🔥 12 wks</td>
                    <td>320 hrs</td>
                    <td><strong>980 pts</strong></td>
                  </tr>
                  <tr style={{ background: 'rgba(34,197,94,0.05)' }}>
                    <td><strong>🥈 #2</strong></td>
                    <td><strong>Dr. Meena</strong></td>
                    <td>SOA Faculty Advisor</td>
                    <td><span className="badge badge-live">👑 Legend</span></td>
                    <td>🔥 18 wks</td>
                    <td>360 hrs</td>
                    <td><strong>920 pts</strong></td>
                  </tr>
                  <tr>
                    <td><strong>🥉 #3</strong></td>
                    <td><strong>Aditya Rao</strong></td>
                    <td>SOA ITER (ECE 2nd Year)</td>
                    <td><span className="badge badge-upcoming">🎯 Contributor</span></td>
                    <td>🔥 8 wks</td>
                    <td>310 hrs</td>
                    <td><strong>900 pts</strong></td>
                  </tr>
                  <tr style={{ background: 'rgba(249,115,22,0.08)', fontWeight: 600 }}>
                    <td><strong>📍 #{member.rank} (YOU)</strong></td>
                    <td><strong>{member.name}</strong></td>
                    <td>Local Community / Volunteer</td>
                    <td><span className="badge badge-approved">🎯 {member.badge}</span></td>
                    <td>🔥 {member.streak} wks</td>
                    <td>{member.verifiedHours} hrs</td>
                    <td><strong>{member.score} pts</strong></td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* ===================== TAB: DONATE ===================== */}
        {activeKey === 'donate' && (
          <div className="md-subview">
            <div className="md-subview-header">
              <div>
                <h2>Donate What Matters</h2>
                <p>JAAGO collects old books, clothes, school bags, and tree saplings to distribute directly to underprivileged communities.</p>
              </div>
            </div>

            <div className="ad-two-col">
              {/* Form */}
              <div className="card ad-panel">
                <h3 className="md-card-title">📦 Log an Item Donation</h3>
                <p style={{ fontSize: 13, color: '#64748b', marginBottom: 16 }}>
                  Each verified donation logs +15 JAAGO Score to your profile.
                </p>
                <form onSubmit={handleDonateSubmit}>
                  <label style={{ fontSize: 13, fontWeight: 600, display: 'block', marginBottom: 6 }}>
                    Select Donation Category
                  </label>
                  <select
                    className="ad-select"
                    value={donateType}
                    onChange={e => setDonateType(e.target.value as any)}
                  >
                    <option value="Old Books">Old Books & Notebooks</option>
                    <option value="Clothes">Wearable Warm/Clean Clothes</option>
                    <option value="School Bags">School Bags & Stationery Kits</option>
                    <option value="Saplings">Native Tree Saplings</option>
                  </select>

                  <label style={{ fontSize: 13, fontWeight: 600, display: 'block', margin: '12px 0 6px' }}>
                    Quantity (Items / Units)
                  </label>
                  <input
                    type="number"
                    className="la-input"
                    value={donateQty}
                    onChange={e => setDonateQty(e.target.value)}
                    min="1"
                    required
                  />

                  <label style={{ fontSize: 13, fontWeight: 600, display: 'block', margin: '12px 0 6px' }}>
                    Drop-off Location
                  </label>
                  <select
                    className="ad-select"
                    value={donateLocation}
                    onChange={e => setDonateLocation(e.target.value)}
                  >
                    <option value="ITER Campus Desk">SOA ITER Campus Helpdesk</option>
                    <option value="SUM Hospital Desk">SUM Hospital Blood & Relief Desk</option>
                    <option value="Chandaka Center">Chandaka Village Collection Center</option>
                    <option value="Khandagiri Desk">Khandagiri Community Center</option>
                  </select>

                  <button type="submit" className="btn btn-primary" style={{ width: '100%', marginTop: 16 }}>
                    Submit Donation (+15 Points)
                  </button>
                </form>
              </div>

              {/* Past Donations */}
              <div className="card ad-panel">
                <h3 className="md-card-title">📋 Your Donation History</h3>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 12, marginTop: 12 }}>
                  {donationsList.map(d => (
                    <div key={d.id} className="md-donation-history-item">
                      <div>
                        <strong>{d.quantity}x {d.itemType}</strong>
                        <p style={{ fontSize: 12, color: '#64748b' }}>Drop-off: {d.dropOffLocation} · {d.date}</p>
                      </div>
                      <span className={`badge badge-${d.status === 'Verified' ? 'approved' : 'pending'}`}>
                        {d.status} (+{d.points} pts)
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ===================== TAB: IMPACT MAP ===================== */}
        {activeKey === 'map' && (
          <div className="md-subview">
            <div className="md-subview-header">
              <div>
                <h2>Your Personal Impact Map</h2>
                <p>Pins marking your verified volunteer teaching, plantation, and medical camp sites in Odisha.</p>
              </div>
            </div>
            <div className="card ad-panel">
              <div className="fac-map-placeholder">
                <span className="fac-map-text">📍 4 Verified Contribution Sites</span>
                <span className="fac-map-sub">
                  1. Sundarpada School (18 Teaching Sessions) · 2. Chandaka Forest Belt (42 Trees Planted) · 3. SUM Hospital (2 Blood Donations) · 4. Khandagiri Center (Slum Mentoring)
                </span>
              </div>
            </div>
          </div>
        )}

        {/* ===================== TAB: SETTINGS ===================== */}
        {activeKey === 'settings' && (
          <div className="md-subview">
            <div className="md-subview-header">
              <div>
                <h2>Profile Completion & Preferences</h2>
                <p>Complete your profile fields to help JAAGO match you with relevant missions & emergency alerts.</p>
              </div>
            </div>

            {settingsSavedToast && (
              <div className="md-global-toast" style={{ background: '#22c55e' }}>
                ✓ Profile successfully saved!
              </div>
            )}

            <div className="card ad-panel" style={{ maxWidth: 640 }}>
              <form onSubmit={handleSaveSettings}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 16, marginBottom: 20 }}>
                  <img src={member.avatar} alt={member.name} style={{ width: 64, height: 64, borderRadius: '50%', objectFit: 'cover' }} />
                  <div>
                    <strong style={{ fontSize: 16 }}>{member.name}</strong>
                    <p style={{ fontSize: 13, color: '#64748b' }}>{member.email} · {member.role}</p>
                  </div>
                </div>

                <label style={{ fontSize: 13, fontWeight: 600, display: 'block', marginBottom: 6 }}>
                  Volunteer Bio
                </label>
                <textarea
                  className="la-input"
                  style={{ minHeight: 60, marginBottom: 16 }}
                  value={profileBio}
                  onChange={e => setProfileBio(e.target.value)}
                />

                <div className="ad-two-col" style={{ marginBottom: 16 }}>
                  <div>
                    <label style={{ fontSize: 13, fontWeight: 600, display: 'block', marginBottom: 6 }}>
                      Blood Group (for SOS Alerts)
                    </label>
                    <select
                      className="ad-select"
                      value={profileBloodGroup}
                      onChange={e => setProfileBloodGroup(e.target.value)}
                    >
                      <option>O+</option><option>O-</option><option>A+</option><option>A-</option>
                      <option>B+</option><option>B-</option><option>AB+</option><option>AB-</option>
                    </select>
                  </div>
                  <div>
                    <label style={{ fontSize: 13, fontWeight: 600, display: 'block', marginBottom: 6 }}>
                      Mobile Number
                    </label>
                    <input
                      type="text"
                      className="la-input"
                      value={member.mobile}
                      onChange={e => setMember({ ...member, mobile: e.target.value })}
                    />
                  </div>
                </div>

                <label style={{ fontSize: 13, fontWeight: 600, display: 'block', marginBottom: 6 }}>
                  Skills & Interests
                </label>
                <input
                  type="text"
                  className="la-input"
                  style={{ marginBottom: 16 }}
                  value={profileSkills}
                  onChange={e => setProfileSkills(e.target.value)}
                />

                <button type="submit" className="btn btn-primary" style={{ width: '100%' }}>
                  Save Profile Changes
                </button>
              </form>
            </div>
          </div>
        )}
      </div>

      {/* ===================== MODAL: BADGES ===================== */}
      {showBadgesModal && (
        <div className="admin-sub-overlay" onClick={() => setShowBadgesModal(false)}>
          <div className="card md-modal-card" onClick={e => e.stopPropagation()}>
            <div className="md-card-header">
              <h3 className="md-card-title">🏅 JAAGO Badge Tiers & Rewards</h3>
              <button className="md-freeze__close" onClick={() => setShowBadgesModal(false)}>✕</button>
            </div>
            <p style={{ fontSize: 13, color: '#64748b', marginBottom: 16 }}>
              Advance from Seedling to Legend by earning points through verified actions.
            </p>
            <div className="md-badge-tiers-list">
              {BADGE_TIERS.map(b => {
                const isCurrent = b.tier === member.badge;
                const isEarned = member.score >= b.minPoints;
                return (
                  <div key={b.tier} className={`md-badge-tier-item${isCurrent ? ' current' : ''}${isEarned ? ' earned' : ' locked'}`}>
                    <span className="md-badge-tier-emoji">{b.emoji}</span>
                    <div style={{ flex: 1 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <strong>{b.tier}</strong>
                        {isCurrent && <span className="badge badge-live">CURRENT</span>}
                        {isEarned && !isCurrent && <span className="badge badge-approved">EARNED</span>}
                      </div>
                      <p style={{ fontSize: 12, color: '#64748b' }}>{b.minPoints} Points Required · Reward: {b.reward}</p>
                    </div>
                  </div>
                );
              })}
            </div>
            <button className="btn btn-primary" style={{ width: '100%', marginTop: 16 }} onClick={() => setShowBadgesModal(false)}>
              Got it
            </button>
          </div>
        </div>
      )}

      {/* ===================== MODAL: SCORE BREAKDOWN ===================== */}
      {showBreakdownModal && (
        <div className="admin-sub-overlay" onClick={() => setShowBreakdownModal(false)}>
          <div className="card md-modal-card" onClick={e => e.stopPropagation()}>
            <div className="md-card-header">
              <h3 className="md-card-title">📊 Score Breakdown ({member.score} Points Total)</h3>
              <button className="md-freeze__close" onClick={() => setShowBreakdownModal(false)}>✕</button>
            </div>
            <div className="md-breakdown-list">
              {SCORE_BREAKDOWN.map(s => (
                <div key={s.pillar} className="md-breakdown-row">
                  <div>
                    <strong>{s.pillar}</strong>
                    <p style={{ fontSize: 12, color: '#64748b' }}>{s.details}</p>
                  </div>
                  <span className="md-breakdown-pts">+{s.points} pts</span>
                </div>
              ))}
            </div>
            <button className="btn btn-outline" style={{ width: '100%', marginTop: 16 }} onClick={() => setShowBreakdownModal(false)}>
              Close Breakdown
            </button>
          </div>
        </div>
      )}

      {/* ===================== MODAL: LOG HOURS ===================== */}
      {showLogHoursModal && (
        <div className="admin-sub-overlay" onClick={() => setShowLogHoursModal(false)}>
          <div className="card md-modal-card" onClick={e => e.stopPropagation()}>
            <div className="md-card-header">
              <h3 className="md-card-title">⏱️ Log Outside Service Hours</h3>
              <button className="md-freeze__close" onClick={() => setShowLogHoursModal(false)}>✕</button>
            </div>
            <form onSubmit={handleLogHoursSubmit}>
              <label style={{ fontSize: 13, fontWeight: 600, display: 'block', marginBottom: 4 }}>
                Activity / Mission Title
              </label>
              <input
                type="text"
                className="la-input"
                style={{ marginBottom: 12 }}
                value={logMissionName}
                onChange={e => setLogMissionName(e.target.value)}
                required
              />

              <label style={{ fontSize: 13, fontWeight: 600, display: 'block', marginBottom: 4 }}>
                Hours Volunteered
              </label>
              <input
                type="number"
                className="la-input"
                style={{ marginBottom: 12 }}
                value={logHours}
                onChange={e => setLogHours(e.target.value)}
                min="1"
                max="24"
                required
              />

              <label style={{ fontSize: 13, fontWeight: 600, display: 'block', marginBottom: 4 }}>
                Date of Service
              </label>
              <input
                type="date"
                className="la-input"
                style={{ marginBottom: 16 }}
                value={logDate}
                onChange={e => setLogDate(e.target.value)}
                required
              />

              <button type="submit" className="btn btn-primary" style={{ width: '100%' }}>
                Submit for Verification (+{parseInt(logHours, 10) * 5 || 15} pts)
              </button>
            </form>
          </div>
        </div>
      )}

      {/* ===================== MODAL: INSTAGRAM SHARE ===================== */}
      {showShareModal && (
        <div className="admin-sub-overlay" onClick={() => setShowShareModal(false)}>
          <div className="card md-share-modal" onClick={e => e.stopPropagation()}>
            <div className="md-share-card">
              <div className="md-share-header">
                <img src="/images/jaago-logo.jpg" alt="JAAGO" style={{ width: 36, height: 36, borderRadius: 8 }} />
                <div>
                  <strong style={{ color: '#fff' }}>SOA JAAGO</strong>
                  <p style={{ fontSize: 11, color: '#93c5fd' }}>उद्धरेदात्मनात्मानम्</p>
                </div>
              </div>
              <div style={{ textAlign: 'center', margin: '24px 0' }}>
                <img
                  src={member.avatar}
                  alt={member.name}
                  style={{ width: 80, height: 80, borderRadius: '50%', border: '3px solid #60a5fa', margin: '0 auto 12px' }}
                />
                <h3 style={{ color: '#fff', fontSize: 20 }}>{member.name}</h3>
                <span className="badge badge-live">🎯 {member.badge} Volunteer</span>
              </div>
              <div className="md-share-stats-grid">
                <div><span>{member.score}</span><small>Points</small></div>
                <div><span>{member.verifiedHours}h</span><small>Hours</small></div>
                <div><span>{member.missionsCompleted}</span><small>Missions</small></div>
              </div>
              <p style={{ textAlign: 'center', fontSize: 11, color: '#94a3b8', marginTop: 16 }}>
                Verified by SOA JAAGO Core Committee · jaago.soa.ac.in
              </p>
            </div>
            <button
              className="btn btn-primary"
              style={{ width: '100%', marginTop: 16 }}
              onClick={() => {
                alert('✨ Impact Card copied! Ready to paste into Instagram Story.');
                setShowShareModal(false);
              }}
            >
              Copy Image to Clipboard
            </button>
          </div>
        </div>
      )}
    </DashboardLayout>
  );
}
