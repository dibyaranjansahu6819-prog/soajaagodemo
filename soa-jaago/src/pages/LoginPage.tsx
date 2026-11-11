// SOA JAAGO — Login Page (Split Layout)
import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { User, Building2, ShieldCheck, Crown, MapPin } from 'lucide-react';
import { useApp } from '../context/AppContext';
import './LoginPage.css';

type RoleChoice = 'member' | 'teacher' | 'admin';

const ROLES: { key: RoleChoice; icon: React.ReactNode; iconClass: string; title: string; who: string; desc: string }[] = [
  {
    key: 'member',
    icon: <User size={22} />,
    iconClass: 'member',
    title: 'Member',
    who: 'Students, locals, volunteers',
    desc: 'Join missions, volunteer, share stories, and make an impact.',
  },
  {
    key: 'teacher',
    icon: <Building2 size={22} />,
    iconClass: 'teacher',
    title: 'Teacher / Organization',
    who: 'Faculty, partner NGOs, corporates',
    desc: 'Create and manage missions, track impact, and engage your community.',
  },
  {
    key: 'admin',
    icon: <ShieldCheck size={22} />,
    iconClass: 'admin',
    title: 'Admin',
    who: 'Core committee only',
    desc: 'Manage platform, verify content, monitor impact, and ensure safety.',
  },
];

export default function LoginPage() {
  const [selectedRole, setSelectedRole] = useState<RoleChoice>('member');
  const [showAdminSub, setShowAdminSub] = useState(false);
  const navigate = useNavigate();
  const { login } = useApp();

  const handleContinue = () => {
    if (selectedRole === 'member') {
      navigate('/onboarding');
    } else if (selectedRole === 'teacher') {
      navigate('/onboarding?role=teacher');
    } else {
      setShowAdminSub(true);
    }
  };

  const handleAdminChoice = (type: 'main-admin' | 'local-admin') => {
    login(type);
    if (type === 'main-admin') {
      navigate('/admin');
    } else {
      navigate('/local-admin');
    }
  };

  return (
    <div className="login-page">
      {/* ===== LEFT PANEL ===== */}
      <div className="login-left">
        {/* Decorative leaves */}
        <div className="login-leaf login-leaf-1" />
        <div className="login-leaf login-leaf-2" />
        <div className="login-leaf login-leaf-3" />
        <div className="login-leaf login-leaf-4" />

        {/* Logo */}
        <div className="login-logo">
          <img src="/images/jaago-logo.jpg" alt="JAAGO" className="login-logo-img" />
          <span className="login-logo-text">JAAGO</span>
        </div>

        {/* Main content */}
        <div className="login-left-content">
          <h1 className="login-headline">
            Small Acts Create<br />
            <span className="highlight">Lasting Change</span>
          </h1>
          <p className="login-subtitle">
            Join India's fastest growing student-led movement.
          </p>
        </div>

        {/* Bottom stat cards */}
        <div className="login-stats">
          <div className="login-stat-card">
            <div className="login-stat-value">800+</div>
            <div className="login-stat-label">Active Volunteers</div>
          </div>
          <div className="login-stat-card">
            <div className="login-stat-value">3,200+</div>
            <div className="login-stat-label">Trees Planted</div>
          </div>
          <div className="login-stat-card">
            <div className="login-stat-value">50+</div>
            <div className="login-stat-label">Community Initiatives</div>
          </div>
        </div>
      </div>

      {/* ===== RIGHT PANEL ===== */}
      <div className="login-right">
        <div className="login-form-container">
          <h2 className="login-welcome">Welcome to JAAGO 👋</h2>
          <p className="login-choose">Choose how you want to make an impact today.</p>

          {/* Role selection */}
          <div className="login-roles">
            {ROLES.map(r => (
              <div
                key={r.key}
                className={`login-role-card${selectedRole === r.key ? ' selected' : ''}`}
                onClick={() => setSelectedRole(r.key)}
              >
                <div className="login-role-radio">
                  <div className="login-role-radio-inner" />
                </div>
                <div className={`login-role-icon ${r.iconClass}`}>{r.icon}</div>
                <div className="login-role-info">
                  <div className="login-role-title">{r.title}</div>
                  <div className="login-role-who">{r.who}</div>
                  <div className="login-role-desc">{r.desc}</div>
                </div>
              </div>
            ))}
          </div>

          {/* Google button */}
          <button className="login-google-btn" onClick={handleContinue}>
            <span className="login-google-g">G</span>
            Continue with Google →
          </button>

          {/* Quick Demo Switcher */}
          <div style={{ marginTop: 20, paddingTop: 16, borderTop: '1px solid #e2e8f0', textAlign: 'center' }}>
            <span style={{ fontSize: 12, color: '#64748b', fontWeight: 600, display: 'block', marginBottom: 8, letterSpacing: '0.5px' }}>
              ⚡ 1-CLICK INSTANT DEMO ACCESS
            </span>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => { login('member'); navigate('/dashboard'); }}
              >
                👤 Member (Rohan)
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => { login('teacher'); navigate('/faculty'); }}
              >
                🏫 Teacher (Dr. Meena)
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => { login('main-admin'); navigate('/admin'); }}
              >
                🛡️ Main Admin (Riya)
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => { login('local-admin'); navigate('/local-admin'); }}
              >
                📷 Local Admin (Event Lead)
              </button>
            </div>
          </div>

          <p className="login-fine-print">
            We use Google to verify your email. Essential profile details will be asked after your first login.
          </p>
        </div>
      </div>

      {/* ===== ADMIN SUB-SELECTION OVERLAY ===== */}
      {showAdminSub && (
        <div className="admin-sub-overlay" onClick={() => setShowAdminSub(false)}>
          <div className="admin-sub-card" onClick={e => e.stopPropagation()}>
            <h3 className="admin-sub-title">Select Admin Type</h3>
            <p className="admin-sub-desc">Choose your admin access level to proceed.</p>
            <div className="admin-sub-options">
              <div className="admin-sub-option" onClick={() => handleAdminChoice('main-admin')}>
                <div className="admin-sub-option-icon main">
                  <Crown size={20} />
                </div>
                <div className="admin-sub-option-info">
                  <h4>Main Admin</h4>
                  <p>Full platform access — manage everything.</p>
                </div>
              </div>
              <div className="admin-sub-option" onClick={() => handleAdminChoice('local-admin')}>
                <div className="admin-sub-option-icon local">
                  <MapPin size={20} />
                </div>
                <div className="admin-sub-option-info">
                  <h4>Local Admin</h4>
                  <p>Event management & poster approvals.</p>
                </div>
              </div>
            </div>
            <button className="admin-sub-back" onClick={() => setShowAdminSub(false)}>
              ← Back to role selection
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
