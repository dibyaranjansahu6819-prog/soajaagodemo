// SOA JAAGO — Admin portal login (separate app, port 5174 in development).
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Lock, Mail, Eye, EyeOff, Crown, QrCode, Megaphone, ArrowRight, Loader2 } from 'lucide-react';
import ReCaptcha from '../components/ui/ReCaptcha';
import { useApp } from '../context/AppContext';
import { checkCredentials, startAdminSession, getAdminSession, homeFor } from './adminAuth';
import { adminSignIn, restoreAdmin, errorMessage, ApiError } from './adminApi';
import type { AdminAccount } from './adminAuth';
import './AdminLogin.css';

const ROLES = [
  { icon: Crown, title: 'Main admin', text: 'All page data, local admins, website settings' },
  { icon: QrCode, title: 'Local admin — attendance', text: 'Scan member QR codes at events' },
  { icon: Megaphone, title: 'Local admin — event team', text: 'Hero posters and landing details' },
];

const DEMO = [
  { label: 'Main admin', email: 'main@soajaago.com', password: 'Main@2026' },
  { label: 'Attendance', email: 'attendance@soajaago.com', password: 'Scan@2026' },
  { label: 'Event team', email: 'events@soajaago.com', password: 'Event@2026' },
];

export default function AdminLogin() {
  const navigate = useNavigate();
  const { login } = useApp();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [human, setHuman] = useState(false);
  const [captchaToken, setCaptchaToken] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    // a returning admin: the demo session plus a live API session (refresh cookie) goes straight in
    const s = getAdminSession();
    if (s) {
      void restoreAdmin().then((ok) => {
        if (!ok) return;
        login(s.role);
        navigate(homeFor(s));
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const finish = (acc: AdminAccount) => {
    startAdminSession(acc);
    login(acc.role);
    navigate(homeFor(acc));
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!human) {
      setError('Please complete the reCAPTCHA check first.');
      return;
    }
    setBusy(true);
    // The demo sign-in screen stays: it checks the demo accounts first. Then the same email and password sign in to
    // the API (accounts from `manage.py seed_dev_admins`), so every panel works on real data.
    const r = checkCredentials(email, password);
    if (!r.ok) {
      setBusy(false);
      setError(r.error);
      return;
    }
    adminSignIn(r.account.email, password, captchaToken)
      .then(() => finish(r.account))
      .catch((err) => {
        // a refusal from the server (wrong captcha, wrong password, locked) is shown as it is; the setup hint is only for
        // "the server could not be reached"
        const refused = err instanceof ApiError;
        setError(refused ? err.message : `${errorMessage(err, 'Could not reach the server.')} Start the backend and run: manage.py seed_dev_admins`);
        setHuman(false);
        setCaptchaToken('');
      })
      .finally(() => setBusy(false));
  };

  return (
    <div className="al">
      <div className="al-side">
        <div className="al-brand">
          <img src="/images/jaago-logo.png" alt="" />
          <div>
            <strong>SOA JAAGO</strong>
            <span>Admin portal</span>
          </div>
        </div>
        <h1>
          Run the movement,
          <br />
          <em>behind the scenes.</em>
        </h1>
        <p>Restricted to the core committee and appointed local admins. Members sign in on the main site.</p>
        <ul className="al-roles">
          {ROLES.map(({ icon: Icon, title, text }) => (
            <li key={title}>
              <span>
                <Icon size={18} />
              </span>
              <div>
                <strong>{title}</strong>
                <small>{text}</small>
              </div>
            </li>
          ))}
        </ul>
      </div>

      <div className="al-main">
        {(
          <form className="al-card" onSubmit={submit} noValidate>
            <span className="al-lock">
              <Lock size={20} />
            </span>
            <h2>Admin sign in</h2>
            <p className="al-sub">Your role decides which workspace opens.</p>

            <label className="al-field">
              <span>Email</span>
              <div>
                <Mail size={16} />
                <input type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@soajaago.com" />
              </div>
            </label>
            <label className="al-field">
              <span>Password</span>
              <div>
                <Lock size={16} />
                <input
                  type={show ? 'text' : 'password'}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                />
                <button type="button" onClick={() => setShow((s) => !s)} aria-label={show ? 'Hide password' : 'Show password'}>
                  {show ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </label>

            <ReCaptcha onVerified={(t) => (setHuman(true), setCaptchaToken(t))} onExpired={() => (setHuman(false), setCaptchaToken(''))} />

            {error && <p className="al-error" role="alert">{error}</p>}

            <button className="al-submit" disabled={busy}>
              {busy ? <Loader2 size={18} className="al-spin" /> : <>Sign in <ArrowRight size={17} /></>}
            </button>

            <div className="al-demo">
              <span>Demo accounts</span>
              <div>
                {DEMO.map((d) => (
                  <button
                    key={d.email}
                    type="button"
                    onClick={() => {
                      setEmail(d.email);
                      setPassword(d.password);
                      setError('');
                    }}
                  >
                    {d.label}
                  </button>
                ))}
              </div>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
