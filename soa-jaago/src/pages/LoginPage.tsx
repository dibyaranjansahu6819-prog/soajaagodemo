// SOA JAAGO — Member sign-in (members only: students, local residents, volunteers).
// Admins sign in on the separate admin portal (see README → "Admin portal").
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { GraduationCap, House, HandHeart, ArrowLeft, Loader2 } from 'lucide-react';
import { useApp } from '../context/AppContext';
import CaptchaCheck from '../components/ui/CaptchaCheck';
import { googleSignIn, startSession } from '../member/memberAuth';
import './LoginPage.css';

const WHO = [
  { icon: GraduationCap, label: 'Students' },
  { icon: House, label: 'Local residents' },
  { icon: HandHeart, label: 'Volunteers' },
];

export default function LoginPage() {
  const navigate = useNavigate();
  const { login } = useApp();
  const [captchaToken, setCaptchaToken] = useState('');
  const [busy, setBusy] = useState(false);

  const handleGoogle = async () => {
    if (!captchaToken || busy) return;
    setBusy(true);
    const account = await googleSignIn();
    const kind = startSession(account);
    if (kind === 'returning') {
      login('member');
      navigate('/dashboard');
    } else {
      navigate('/onboarding');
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
          <img src="/images/jaago-logo.png" alt="JAAGO" className="login-logo-img" />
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
          <Link to="/" className="login-back">
            <ArrowLeft size={15} /> Back to home
          </Link>
          <h2 className="login-welcome">Join JAAGO</h2>
          <p className="login-choose">Sign in with Google to join missions, play daily challenges and earn your JAAGO Score.</p>

          <div className="login-who" aria-label="Who can join">
            {WHO.map(({ icon: Icon, label }) => (
              <span key={label}>
                <Icon size={15} /> {label}
              </span>
            ))}
          </div>

          <div className="login-steps">
            <span className="login-step-n">1</span>
            <CaptchaCheck onVerified={setCaptchaToken} />
          </div>

          <div className="login-steps">
            <span className="login-step-n">2</span>
            <button className="login-google-btn" onClick={handleGoogle} disabled={!captchaToken || busy}>
              {busy ? <Loader2 size={18} className="login-spin" /> : <span className="login-google-g">G</span>}
              {busy ? 'Signing you in…' : 'Continue with Google'}
            </button>
          </div>

          <p className="login-fine-print">
            First time? We’ll ask only a few details (about 30 seconds). Already a member? You’ll go straight to your dashboard.
          </p>
        </div>
      </div>
    </div>
  );
}
