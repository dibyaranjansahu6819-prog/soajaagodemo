import { useState, useEffect } from 'react';
import {
  BarChart3, Map as MapIcon, LineChart, Image as ImageIcon, FileCheck, Globe,
  Download, Users, TreePine, Clock, Heart, Building2
} from 'lucide-react';
import { PieChart, Pie, Cell, AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend } from 'recharts';
import DashboardLayout from '../components/layout/DashboardLayout';
import type { SidebarItem } from '../components/layout/DashboardLayout';
import { useApp } from '../context/AppContext';
import {
  PILLAR_HOURS, VOLUNTEER_GROWTH, SDG_CARDS, VERIFIED_RECORDS,
  SROI_DATA, GALLERY_ITEMS, MAP_MARKERS
} from '../data/mockData';
import './FacultyDashboard.css';

const SIDEBAR_ITEMS: SidebarItem[] = [
  { key: 'overview', label: 'Impact Overview', icon: BarChart3 },
  { key: 'map', label: 'Live Impact Map', icon: MapIcon },
  { key: 'analytics', label: 'Analytics & Reports', icon: LineChart },
  { key: 'gallery', label: 'Mission & Event Gallery', icon: ImageIcon },
  { key: 'records', label: 'Verified Records', icon: FileCheck },
  { key: 'sdg', label: 'SDG Alignment', icon: Globe },
  { key: 'download', label: 'Download Reports', icon: Download },
];

const KPIS = [
  { label: 'People Reached', value: '1,250+', trend: '↑ 12%', detail: 'from last semester', icon: Users, color: '#2563eb' },
  { label: 'Active Student Volunteers', value: '812', trend: '↑ 18%', detail: 'from last semester', icon: Users, color: '#06b6d4' },
  { label: 'Trees Planted', value: '3,200+', trend: '↑ 8%', detail: 'from last semester', icon: TreePine, color: '#22c55e' },
  { label: 'Verified Volunteer Hours', value: '38,400', trend: '↑ 22%', detail: 'from last semester', icon: Clock, color: '#f97316' },
  { label: 'Health Camps Conducted', value: '65', trend: '↑ 15%', detail: 'from last semester', icon: Heart, color: '#ef4444' },
  { label: 'Villages Covered', value: '28', trend: '↑ 45%', detail: 'from last semester', icon: Building2, color: '#8b5cf6' },
];

const PILLAR_COLORS = ['#2563eb', '#22c55e', '#ef4444', '#8b5cf6', '#f97316', '#06b6d4', '#ec4899'];
const MAP_LEGEND = [
  { label: 'Teaching Centers', count: 42, color: '#f97316' },
  { label: 'Tree Plantation Sites', count: 28, color: '#22c55e' },
  { label: 'Health Camp Locations', count: 18, color: '#ef4444' },
  { label: 'Village Development Zones', count: 12, color: '#2563eb' },
];

export default function FacultyDashboard() {
  const { isLoggedIn, login } = useApp();
  const [activeKey, setActiveKey] = useState('overview');

  // Filters for verified records
  const [selectedBranch, setSelectedBranch] = useState('All Branches');
  const [selectedYear, setSelectedYear] = useState('All Years');
  const [searchQuery, setSearchQuery] = useState('');

  // Selected map district
  const [selectedDistrict, setSelectedDistrict] = useState('All Districts');

  useEffect(() => {
    if (!isLoggedIn) login('teacher');
  }, [isLoggedIn, login]);

  const totalHours = PILLAR_HOURS.reduce((s, p) => s + p.hours, 0);

  const filteredRecords = VERIFIED_RECORDS.filter(r => {
    const matchesSearch = r.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
                          r.categoryOrg.toLowerCase().includes(searchQuery.toLowerCase()) ||
                          r.topPillar.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesSearch;
  });

  return (
    <DashboardLayout
      sidebarItems={SIDEBAR_ITEMS}
      activeKey={activeKey}
      onNavChange={setActiveKey}
      brandLabel="SOA JAAGO"
      brandSub="FACULTY PORTAL"
    >
      <div className="fac-dash">
        {/* ===================== TAB: OVERVIEW ===================== */}
        {activeKey === 'overview' && (
          <>
            <div className="fac-header">
              <div>
                <h1 className="fac-heading">JAAGO Impact at a Glance</h1>
                <p className="fac-sub">Verified action. Measurable change. Stronger communities.</p>
              </div>
              <div className="fac-header-right">
                <span className="fac-live-badge">● Last updated: Live — Oct 15, 2026 | 11:30 AM</span>
                <span className="ad-month">📅 Oct 2026</span>
              </div>
            </div>

            {/* KPIs */}
            <div className="fac-kpis">
              {KPIS.map(k => {
                const Icon = k.icon;
                return (
                  <div key={k.label} className="card fac-kpi">
                    <div className="fac-kpi-icon" style={{ background: `${k.color}15`, color: k.color }}>
                      <Icon size={20} />
                    </div>
                    <span className="fac-kpi-value">{k.value}</span>
                    <span className="fac-kpi-label">{k.label}</span>
                    <span className="fac-kpi-trend">
                      {k.trend} <small>{k.detail}</small>
                    </span>
                  </div>
                );
              })}
            </div>

            {/* Map Preview */}
            <div className="card fac-map-card">
              <div className="md-card-header">
                <h3 className="md-card-title">📊 Live Impact Heatmap</h3>
                <button className="section-link" onClick={() => setActiveKey('map')}>
                  Full Map View →
                </button>
              </div>
              <div className="fac-map-placeholder">
                <span className="fac-map-text">🗺️ Impact Map — Bhubaneswar Region</span>
                <span className="fac-map-sub">
                  42 Teaching Centers · 28 Plantation Sites · 18 Health Camps · 12 Village Zones
                </span>
              </div>
              <div className="fac-map-legend">
                {MAP_LEGEND.map(l => (
                  <div key={l.label} className="fac-legend-item">
                    <span className="fac-legend-dot" style={{ background: l.color }} />
                    <span>{l.label} ({l.count})</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Charts Row */}
            <div className="ad-two-col">
              {/* Pillar Donut */}
              <div className="card ad-panel">
                <h3 className="md-card-title">Impact by Pillar (Verified Volunteer Hours)</h3>
                <div className="fac-donut-wrap">
                  <ResponsiveContainer width="100%" height={280}>
                    <PieChart>
                      <Pie
                        data={PILLAR_HOURS}
                        dataKey="hours"
                        nameKey="pillar"
                        cx="50%"
                        cy="50%"
                        innerRadius={60}
                        outerRadius={100}
                        paddingAngle={2}
                      >
                        {PILLAR_HOURS.map((_, i) => (
                          <Cell key={i} fill={PILLAR_COLORS[i % PILLAR_COLORS.length]} />
                        ))}
                      </Pie>
                      <Tooltip />
                      <Legend iconType="circle" formatter={v => <span style={{ fontSize: 12 }}>{v}</span>} />
                    </PieChart>
                  </ResponsiveContainer>
                  <div className="fac-donut-center">
                    <span className="fac-donut-total">{totalHours.toLocaleString()}</span>
                    <span>Total Hours</span>
                  </div>
                </div>
              </div>

              {/* Growth Chart */}
              <div className="card ad-panel">
                <h3 className="md-card-title">Volunteer Growth Over Time</h3>
                <ResponsiveContainer width="100%" height={280}>
                  <AreaChart data={VOLUNTEER_GROWTH}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Area
                      type="monotone"
                      dataKey="totalMembers"
                      name="Total Members"
                      stroke="#1e40af"
                      fill="#1e40af"
                      fillOpacity={0.15}
                      strokeWidth={2}
                    />
                    <Area
                      type="monotone"
                      dataKey="activeVolunteers"
                      name="Active Volunteers"
                      stroke="#06b6d4"
                      fill="#06b6d4"
                      fillOpacity={0.1}
                      strokeWidth={2}
                    />
                    <Area
                      type="monotone"
                      dataKey="missions"
                      name="Missions"
                      stroke="#94a3b8"
                      fill="#94a3b8"
                      fillOpacity={0.05}
                      strokeWidth={2}
                    />
                    <Legend iconType="line" />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* SDG */}
            <div className="card fac-sdg-card">
              <div className="md-card-header">
                <h3 className="md-card-title">UN SDG Alignment</h3>
                <button className="section-link" onClick={() => setActiveKey('sdg')}>
                  View Detailed Mapping →
                </button>
              </div>
              <div className="fac-sdg-grid">
                {SDG_CARDS.map(s => (
                  <div key={s.number} className="fac-sdg" style={{ background: s.color }}>
                    <span className="fac-sdg-num">{s.number}</span>
                    <span className="fac-sdg-title">{s.title}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Verified Records Table */}
            <div className="card ad-panel">
              <div className="md-card-header">
                <h3 className="md-card-title">Verified Student & Volunteer Achievements</h3>
                <button className="section-link" onClick={() => setActiveKey('records')}>
                  Full Directory →
                </button>
              </div>
              <table className="ad-table fac-table">
                <thead>
                  <tr>
                    <th>#</th>
                    <th>Member Name</th>
                    <th>Category/Org</th>
                    <th>Verified Hours</th>
                    <th>Initiatives</th>
                    <th>Top Pillar</th>
                    <th>Badge</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredRecords.map(r => (
                    <tr key={r.rank}>
                      <td>{r.rank}</td>
                      <td><strong>{r.name}</strong></td>
                      <td>{r.categoryOrg}</td>
                      <td>{r.verifiedHours} hrs</td>
                      <td>{r.initiatives}</td>
                      <td>
                        <span className="fac-pillar-dot" style={{ background: r.topPillarColor }} />
                        {r.topPillar}
                      </td>
                      <td>
                        <span className="badge" style={{ background: `${r.badgeColor}20`, color: r.badgeColor }}>
                          {r.badge}
                        </span>
                      </td>
                      <td>
                        <button
                          className="btn btn-primary btn-sm"
                          onClick={() => alert(`Opening official verified transcript for ${r.name}...`)}
                        >
                          View Transcript
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* SROI */}
            <div className="card fac-sroi">
              <h3 className="md-card-title">📈 Social Return on Investment (SROI)</h3>
              <p className="fac-sroi-text">JAAGO volunteers have generated</p>
              <p className="fac-sroi-value">₹ {SROI_DATA.total.toLocaleString('en-IN')}</p>
              <p className="fac-sroi-text">in quantifiable societal value for Odisha this academic year.</p>
              <div className="fac-sroi-grid">
                {SROI_DATA.breakdown.map((b, i) => (
                  <div key={i} className="fac-sroi-item">
                    <span className="fac-sroi-icon">{b.icon}</span>
                    <span className="fac-sroi-amt">₹ {b.value.toLocaleString('en-IN')}</span>
                    <span className="fac-sroi-label">{b.label}</span>
                    <span className="fac-sroi-detail">{b.detail}</span>
                  </div>
                ))}
              </div>
              <p className="fac-sroi-disclaimer">⚠️ Demo/Illustrative value based on standard Indian NGO SROI metrics</p>
            </div>
          </>
        )}

        {/* ===================== TAB: LIVE IMPACT MAP ===================== */}
        {activeKey === 'map' && (
          <div className="md-subview">
            <div className="md-subview-header">
              <div>
                <h2>Live Regional Impact Heatmap & Activity Pins</h2>
                <p>Track initiatives, schools, and health camps across Bhubaneswar, Khordha, and Cuttack.</p>
              </div>
              <select
                className="ad-select"
                style={{ width: 180 }}
                value={selectedDistrict}
                onChange={e => setSelectedDistrict(e.target.value)}
              >
                <option>All Districts</option>
                <option>Bhubaneswar Urban</option>
                <option>Chandaka Forest Belt</option>
                <option>Jatni Village Cluster</option>
              </select>
            </div>

            <div className="card ad-panel">
              <div className="fac-map-placeholder" style={{ height: 420 }}>
                <span className="fac-map-text">📍 Interactive Impact Heatmap — 10 Verified Clusters</span>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', justifyContent: 'center', maxWidth: 600, marginTop: 12 }}>
                  {MAP_MARKERS.map((m, i) => (
                    <span key={i} className="badge badge-upcoming" style={{ padding: '6px 12px' }}>
                      {m.title} ({m.type})
                    </span>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ===================== TAB: ANALYTICS & REPORTS ===================== */}
        {activeKey === 'analytics' && (
          <div className="md-subview">
            <div className="md-subview-header">
              <div>
                <h2>Semester Analytics & NAAC Criterion 3.6 Mapping</h2>
                <p>Quantitative audit of student extension and community service activities.</p>
              </div>
            </div>

            <div className="ad-two-col">
              <div className="card ad-panel">
                <h3 className="md-card-title">Volunteer Hours Distribution</h3>
                <ResponsiveContainer width="100%" height={280}>
                  <PieChart>
                    <Pie data={PILLAR_HOURS} dataKey="hours" nameKey="pillar" cx="50%" cy="50%" outerRadius={90}>
                      {PILLAR_HOURS.map((_, i) => (
                        <Cell key={i} fill={PILLAR_COLORS[i % PILLAR_COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip />
                    <Legend iconType="circle" />
                  </PieChart>
                </ResponsiveContainer>
              </div>

              <div className="card ad-panel">
                <h3 className="md-card-title">Cumulative Volunteer Trajectory</h3>
                <ResponsiveContainer width="100%" height={280}>
                  <AreaChart data={VOLUNTEER_GROWTH}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="month" />
                    <YAxis />
                    <Tooltip />
                    <Area type="monotone" dataKey="totalMembers" stroke="#2563eb" fill="#2563eb" fillOpacity={0.2} />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        )}

        {/* ===================== TAB: MISSION & EVENT GALLERY ===================== */}
        {activeKey === 'gallery' && (
          <div className="md-subview">
            <div className="md-subview-header">
              <div>
                <h2>Field Operations Photographic Gallery</h2>
                <p>Verified photographic proofs submitted from ongoing and completed drives.</p>
              </div>
            </div>

            <div className="gallery-grid">
              {GALLERY_ITEMS.map(item => (
                <div key={item.id} className="gallery-card">
                  <img src={item.image} alt={item.title} className="gallery-card__img" />
                  <span className="gallery-card__badge">{item.category}</span>
                  <div className="gallery-card__overlay">
                    <span className="gallery-card__title">{item.title}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* ===================== TAB: VERIFIED RECORDS ===================== */}
        {activeKey === 'records' && (
          <div className="md-subview">
            <div className="md-subview-header">
              <div>
                <h2>Verified Student Records & Hours Master Log</h2>
                <p>Filter student engagement by branch, college, and pillar for institutional reporting.</p>
              </div>
              <div style={{ display: 'flex', gap: 8 }}>
                <button
                  className="btn btn-outline btn-sm"
                  onClick={() => alert('Exporting full roster to Excel (verified_records_2026.xlsx)...')}
                >
                  <Download size={14} /> Export Excel
                </button>
                <button
                  className="btn btn-primary btn-sm"
                  onClick={() => alert('Generating NAAC Accreditation PDF (naac_extension_activities_2026.pdf)...')}
                >
                  <Download size={14} /> Export NAAC PDF
                </button>
              </div>
            </div>

            <div className="card ad-panel">
              <div className="fac-filters">
                <select className="ad-select" value={selectedBranch} onChange={e => setSelectedBranch(e.target.value)}>
                  <option>All Branches</option>
                  <option>B.Tech CSE</option>
                  <option>B.Tech ECE</option>
                  <option>B.Tech Biotech</option>
                </select>
                <select className="ad-select" value={selectedYear} onChange={e => setSelectedYear(e.target.value)}>
                  <option>All Years</option>
                  <option>1st Year</option>
                  <option>2nd Year</option>
                  <option>3rd Year</option>
                  <option>4th Year</option>
                </select>
                <input
                  type="text"
                  placeholder="Search student name, pillar or org..."
                  className="la-input"
                  style={{ flex: 1 }}
                  value={searchQuery}
                  onChange={e => setSearchQuery(e.target.value)}
                />
              </div>

              <table className="ad-table fac-table">
                <thead>
                  <tr>
                    <th>#</th>
                    <th>Member Name</th>
                    <th>Category/Org</th>
                    <th>Verified Hours</th>
                    <th>Initiatives</th>
                    <th>Top Pillar</th>
                    <th>Badge</th>
                    <th>Certificates</th>
                    <th>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredRecords.map(r => (
                    <tr key={r.rank}>
                      <td>{r.rank}</td>
                      <td><strong>{r.name}</strong></td>
                      <td>{r.categoryOrg}</td>
                      <td>{r.verifiedHours} hrs</td>
                      <td>{r.initiatives}</td>
                      <td>
                        <span className="fac-pillar-dot" style={{ background: r.topPillarColor }} />
                        {r.topPillar}
                      </td>
                      <td>
                        <span className="badge" style={{ background: `${r.badgeColor}20`, color: r.badgeColor }}>
                          {r.badge}
                        </span>
                      </td>
                      <td>{r.certificates}</td>
                      <td>
                        <button
                          className="btn btn-outline btn-sm"
                          onClick={() => alert(`Viewing complete service audit record for ${r.name}...`)}
                        >
                          Audit Record
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* ===================== TAB: SDG ALIGNMENT ===================== */}
        {activeKey === 'sdg' && (
          <div className="md-subview">
            <div className="md-subview-header">
              <div>
                <h2>United Nations Sustainable Development Goals (SDG) Alignment</h2>
                <p>Direct mapping of SOA JAAGO's 8 community pillars to the 17 UN SDGs.</p>
              </div>
            </div>

            <div className="card ad-panel">
              <div className="fac-sdg-grid" style={{ marginBottom: 24 }}>
                {SDG_CARDS.map(s => (
                  <div key={s.number} className="fac-sdg" style={{ background: s.color }}>
                    <span className="fac-sdg-num">{s.number}</span>
                    <span className="fac-sdg-title">{s.title}</span>
                  </div>
                ))}
              </div>

              <h4 style={{ marginBottom: 12 }}>Pillar to SDG Mapping Matrix</h4>
              <table className="ad-table">
                <thead>
                  <tr>
                    <th>JAAGO Pillar</th>
                    <th>Primary UN SDG</th>
                    <th>Quantifiable Campus Impact</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td><strong>📚 Education</strong></td>
                    <td>SDG 4: Quality Education</td>
                    <td>310 slum children enrolled in weekly evening bridge classes.</td>
                  </tr>
                  <tr>
                    <td><strong>🌳 Environment</strong></td>
                    <td>SDG 13: Climate Action & SDG 15: Life on Land</td>
                    <td>3,200 native trees planted across Chandaka & Lingraj green corridors.</td>
                  </tr>
                  <tr>
                    <td><strong>🩺 Health</strong></td>
                    <td>SDG 3: Good Health and Well-Being</td>
                    <td>65 free health & blood checkup camps conducted with SUM Hospital.</td>
                  </tr>
                  <tr>
                    <td><strong>💪 Women Empowerment</strong></td>
                    <td>SDG 5: Gender Equality</td>
                    <td>Skill workshops & digital literacy for rural self-help groups.</td>
                  </tr>
                  <tr>
                    <td><strong>🏘️ Village Development</strong></td>
                    <td>SDG 11: Sustainable Cities & Communities</td>
                    <td>28 villages provided sanitation awareness & infrastructure cleanup.</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* ===================== TAB: DOWNLOAD REPORTS ===================== */}
        {activeKey === 'download' && (
          <div className="md-subview">
            <div className="md-subview-header">
              <div>
                <h2>Institutional Accreditation & Reporting Downloads</h2>
                <p>Generate one-click reports pre-formatted for NAAC, NIRF, and CSR compliance.</p>
              </div>
            </div>

            <div className="ad-two-col">
              <div className="card ad-panel">
                <h3 className="md-card-title">📑 NAAC Criterion 3.6 Extension Audit</h3>
                <p style={{ fontSize: 13, color: '#64748b', margin: '8px 0 16px' }}>
                  Includes student roll numbers, verified attendance timestamps, NGO partnerships, and geo-tagged photographic evidence.
                </p>
                <button
                  className="btn btn-primary"
                  onClick={() => alert('Generating Official NAAC Criterion 3.6 Report (PDF)...')}
                >
                  <Download size={14} /> Download NAAC Report (PDF)
                </button>
              </div>

              <div className="card ad-panel">
                <h3 className="md-card-title">💰 Social Return on Investment (SROI) Audit</h3>
                <p style={{ fontSize: 13, color: '#64748b', margin: '8px 0 16px' }}>
                  Complete mathematical breakdown of ₹18,45,000 societal value delivered to the state of Odisha.
                </p>
                <button
                  className="btn btn-outline"
                  onClick={() => alert('Downloading SROI Quantification Financial Audit (PDF)...')}
                >
                  <Download size={14} /> Download SROI Summary (PDF)
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}
