import { useState, useEffect } from 'react';
import { BarChart3, Camera, Image, Settings, Upload, CheckCircle, QrCode } from 'lucide-react';
import DashboardLayout from '../components/layout/DashboardLayout';
import type { SidebarItem } from '../components/layout/DashboardLayout';
import { useApp } from '../context/AppContext';
import { LOCAL_ADMIN_REQUESTS, type ApprovalRequest } from '../data/mockData';
import './LocalAdminDashboard.css';

const SIDEBAR_ITEMS: SidebarItem[] = [
  { key: 'overview', label: 'Overview', icon: BarChart3 },
  { key: 'scan', label: 'Scan Attendance', icon: Camera },
  { key: 'upload', label: 'Upload Requests', icon: Image },
  { key: 'settings', label: 'Settings', icon: Settings },
];

const SCAN_QUEUE = [
  { name: 'Aditya Polai', branch: 'CSE 2nd Year', badge: 'Member' },
  { name: 'Priya Mishra', branch: 'Biotech 3rd Year', badge: 'Active' },
  { name: 'Rohan Patnaik', branch: 'Civil 4th Year', badge: 'Contributor' },
  { name: 'Sneha Das', branch: 'ECE 2nd Year', badge: 'Awakened' },
  { name: 'Arjun Nayak', branch: 'Mechanical 1st Year', badge: 'Seedling' },
];

export default function LocalAdminDashboard() {
  const { isLoggedIn, login } = useApp();
  const [activeKey, setActiveKey] = useState('overview');

  // Attendance scanning state
  const [checkedInCount, setCheckedInCount] = useState(12);
  const [scannedHistory, setScannedHistory] = useState([
    { name: 'Aditya Polai', branch: 'CSE 2nd Year', time: 'Just now', points: 30 },
    { name: 'Karan Sharma', branch: 'CSE 3rd Year', time: '3 mins ago', points: 30 },
    { name: 'Puja Mohapatra', branch: 'ECE 2nd Year', time: '8 mins ago', points: 30 },
  ]);
  const [lastScanned, setLastScanned] = useState(SCAN_QUEUE[0]);
  const [scanToast, setScanToast] = useState('✓ Aditya Polai marked Present. +30 Points awarded.');

  // Poster upload state
  const [posterTitle, setPosterTitle] = useState('');
  const [posterLink, setPosterLink] = useState('');
  const [posterVenue, setPosterVenue] = useState('SUM Hospital, Bhubaneswar');
  const [posterDate, setPosterDate] = useState('28 Oct 2026');
  const [requestsList, setRequestsList] = useState<ApprovalRequest[]>(LOCAL_ADMIN_REQUESTS);

  useEffect(() => {
    if (!isLoggedIn) login('local-admin');
  }, [isLoggedIn, login]);

  const handleSimulateScan = () => {
    const nextIdx = checkedInCount % SCAN_QUEUE.length;
    const nextPerson = SCAN_QUEUE[nextIdx];
    setLastScanned(nextPerson);
    setCheckedInCount(prev => prev + 1);
    setScannedHistory([
      { name: nextPerson.name, branch: nextPerson.branch, time: 'Just now', points: 30 },
      ...scannedHistory,
    ]);
    setScanToast(`✓ ${nextPerson.name} marked Present. +30 Points awarded.`);
  };

  const handleUploadSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!posterTitle.trim()) return;

    const newReq: ApprovalRequest = {
      id: `lar-${Date.now()}`,
      type: 'poster',
      title: posterTitle,
      details: `${posterVenue} • ${posterDate}`,
      submittedBy: 'Rohan (Media Team)',
      submittedOn: 'Just now',
      status: 'PENDING',
      eventVenue: posterVenue,
      eventDate: posterDate,
    };

    setRequestsList([newReq, ...requestsList]);
    setPosterTitle('');
    setPosterLink('');
    alert(`🚀 Request for "${newReq.title}" submitted to Main Admin for approval!`);
  };

  const checkedPercent = Math.min(100, Math.round((checkedInCount / 50) * 100));

  return (
    <DashboardLayout
      sidebarItems={SIDEBAR_ITEMS}
      activeKey={activeKey}
      onNavChange={setActiveKey}
      brandLabel="SOA JAAGO"
      brandSub="LOCAL ADMIN"
    >
      <div className="la-dash">
        {/* Top banner */}
        <div className="la-banner">
          <span className="la-banner-title">Local Admin Portal — Event Manager / Media Team</span>
          <span className="la-banner-event">
            Event: Blood Donation Camp <span className="la-live-dot">●</span> LIVE | 22 Feb 2026 | SUM Hospital, Bhubaneswar
          </span>
        </div>

        {/* ===================== TAB: OVERVIEW ===================== */}
        {activeKey === 'overview' && (
          <div className="la-grid">
            {/* Left: QR Scanner */}
            <div className="card la-scanner">
              <div className="la-scanner-header">
                <Camera size={24} color="#2563eb" />
                <div>
                  <h3>Rapid Attendance Scanner</h3>
                  <p>Scan member QR codes to mark attendance and award points instantly.</p>
                </div>
              </div>
              <p className="la-tips">💡 Ensure good lighting and hold the QR code steady within the viewfinder.</p>

              <div className="la-phone">
                <div className="la-phone-notch"></div>
                <div className="la-phone-screen">
                  <span className="la-phone-brand">Jaago</span>
                  <div className="la-qr-viewfinder">
                    <div className="la-qr-corner tl"></div>
                    <div className="la-qr-corner tr"></div>
                    <div className="la-qr-corner bl"></div>
                    <div className="la-qr-corner br"></div>
                    <span className="la-qr-text">Align Member QR code here...</span>
                  </div>
                  <div className="la-qr-result">
                    <CheckCircle size={16} color="#22c55e" />
                    <div>
                      <strong>{lastScanned.name}</strong>
                      <span>{lastScanned.branch} · {lastScanned.badge}</span>
                    </div>
                  </div>
                </div>
              </div>

              {scanToast && <div className="la-success-toast">{scanToast}</div>}

              <button
                className="btn btn-primary"
                style={{ width: '100%', marginBottom: 16 }}
                onClick={handleSimulateScan}
              >
                <QrCode size={16} /> Tap to Simulate Scanning Next QR Code
              </button>

              <div className="la-counter">
                <span>👥 <strong>{checkedInCount} / 50</strong> volunteers checked in.</span>
                <div className="la-counter-bar">
                  <div className="la-counter-fill" style={{ width: `${checkedPercent}%` }} />
                </div>
              </div>
            </div>

            {/* Right column */}
            <div className="la-right">
              {/* Upload Request */}
              <div className="card la-upload">
                <h3>Submit Poster Request</h3>
                <p className="section-subtitle">Upload event posters, banners, or media content for approval.</p>

                <form onSubmit={handleUploadSubmit}>
                  <div className="la-dropzone" onClick={() => alert('File picker opened: select JPG or PNG poster')}>
                    <Upload size={32} color="#94a3b8" />
                    <span className="la-dropzone-text">Drop new event poster here or click to browse</span>
                    <span className="la-dropzone-hint">Supports JPG, PNG, PDF</span>
                  </div>

                  <div className="la-form">
                    <label>Event Title <span style={{ color: '#ef4444' }}>*</span></label>
                    <input
                      type="text"
                      placeholder="e.g. Anti-Addiction Campus Marathon"
                      className="la-input"
                      value={posterTitle}
                      onChange={e => setPosterTitle(e.target.value)}
                      required
                    />

                    <label>Event Link <span style={{ color: '#94a3b8', fontSize: 11 }}>(optional)</span></label>
                    <input
                      type="text"
                      placeholder="https://..."
                      className="la-input"
                      value={posterLink}
                      onChange={e => setPosterLink(e.target.value)}
                    />
                  </div>

                  <button type="submit" className="btn btn-primary" style={{ width: '100%', marginTop: 12 }}>
                    🚀 Submit to Main Admin for Approval
                  </button>
                </form>
              </div>

              {/* Recent Requests */}
              <div className="card la-requests">
                <div className="md-card-header">
                  <h3 className="md-card-title">Recent Requests</h3>
                  <button className="section-link" onClick={() => setActiveKey('upload')}>
                    View All →
                  </button>
                </div>
                {requestsList.map(r => (
                  <div key={r.id} className="la-request-item">
                    <div className="la-req-thumb"></div>
                    <div className="la-req-info">
                      <strong>{r.title}</strong>
                      <span className="la-req-meta">Submitted by you • {r.submittedOn}</span>
                      {r.eventVenue && <span className="la-req-meta">{r.eventVenue} • {r.eventDate}</span>}
                      <span
                        className={`badge badge-${r.status === 'PENDING' ? 'pending' : 'approved'}`}
                        style={{ marginTop: 4 }}
                      >
                        {r.status}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* ===================== TAB: SCAN ATTENDANCE ===================== */}
        {activeKey === 'scan' && (
          <div className="md-subview">
            <div className="md-subview-header">
              <div>
                <h2>Rapid Venue Attendance Verification</h2>
                <p>Verify attendee QR codes under 3 seconds per volunteer without physical paperwork.</p>
              </div>
              <button className="btn btn-primary" onClick={handleSimulateScan}>
                + Scan QR Code
              </button>
            </div>

            <div className="ad-two-col">
              <div className="card la-scanner">
                <div className="la-phone" style={{ margin: '0 auto' }}>
                  <div className="la-phone-notch"></div>
                  <div className="la-phone-screen">
                    <span className="la-phone-brand">Jaago Camera View</span>
                    <div className="la-qr-viewfinder">
                      <div className="la-qr-corner tl"></div>
                      <div className="la-qr-corner tr"></div>
                      <div className="la-qr-corner bl"></div>
                      <div className="la-qr-corner br"></div>
                      <span className="la-qr-text">Scanning for Member QR...</span>
                    </div>
                    <div className="la-qr-result">
                      <CheckCircle size={16} color="#22c55e" />
                      <div>
                        <strong>{lastScanned.name}</strong>
                        <span>{lastScanned.branch}</span>
                      </div>
                    </div>
                  </div>
                </div>

                <button
                  className="btn btn-primary"
                  style={{ width: '100%', marginTop: 16 }}
                  onClick={handleSimulateScan}
                >
                  ⚡ Tap Camera Shutter (Verify Attendee)
                </button>
              </div>

              <div className="card ad-panel">
                <h3 className="md-card-title">Checked-in Volunteers ({checkedInCount} Total)</h3>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 12 }}>
                  {scannedHistory.map((s, idx) => (
                    <div key={idx} className="md-donation-history-item">
                      <div>
                        <strong>{s.name}</strong>
                        <p style={{ fontSize: 12, color: '#64748b' }}>{s.branch} · {s.time}</p>
                      </div>
                      <span className="badge badge-approved">✓ +{s.points} Pts</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* ===================== TAB: UPLOAD REQUESTS ===================== */}
        {activeKey === 'upload' && (
          <div className="md-subview">
            <div className="md-subview-header">
              <div>
                <h2>Media Team Poster Submission Portal</h2>
                <p>Submit promotional graphics, banners, and event assets for Main Admin approval.</p>
              </div>
            </div>

            <div className="card ad-panel" style={{ maxWidth: 640 }}>
              <form onSubmit={handleUploadSubmit}>
                <div className="la-dropzone" onClick={() => alert('Select file from your device')}>
                  <Upload size={36} color="#2563eb" />
                  <span className="la-dropzone-text">Click or drag image file here</span>
                  <span className="la-dropzone-hint">PNG, JPG or PDF up to 20MB</span>
                </div>

                <div className="la-form">
                  <label>Poster / Initiative Title</label>
                  <input
                    type="text"
                    className="la-input"
                    placeholder="e.g. Mega Clean Campus Marathon"
                    value={posterTitle}
                    onChange={e => setPosterTitle(e.target.value)}
                    required
                  />

                  <label style={{ marginTop: 8 }}>Target Event Venue</label>
                  <input
                    type="text"
                    className="la-input"
                    value={posterVenue}
                    onChange={e => setPosterVenue(e.target.value)}
                  />

                  <label style={{ marginTop: 8 }}>Scheduled Event Date</label>
                  <input
                    type="text"
                    className="la-input"
                    value={posterDate}
                    onChange={e => setPosterDate(e.target.value)}
                  />

                  <button type="submit" className="btn btn-primary" style={{ marginTop: 16 }}>
                    🚀 Dispatch to Main Admin Verification Queue
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* ===================== TAB: SETTINGS ===================== */}
        {activeKey === 'settings' && (
          <div className="md-subview">
            <div className="md-subview-header">
              <div>
                <h2>Local Admin Preferences</h2>
                <p>Sound, camera, and device permissions for event managers.</p>
              </div>
            </div>

            <div className="card ad-panel" style={{ maxWidth: 500 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
                <div>
                  <strong>Sound on QR Scan</strong>
                  <p style={{ fontSize: 12, color: '#64748b' }}>Play audio chime on valid attendance verification</p>
                </div>
                <span className="badge badge-live">ENABLED</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <strong>Vibrate on Scan</strong>
                  <p style={{ fontSize: 12, color: '#64748b' }}>Haptic pulse when member QR code aligns</p>
                </div>
                <span className="badge badge-live">ENABLED</span>
              </div>
            </div>
          </div>
        )}
      </div>
    </DashboardLayout>
  );
}
