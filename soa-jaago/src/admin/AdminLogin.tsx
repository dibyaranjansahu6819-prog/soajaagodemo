// SOA JAAGO — Admin portal login (separate app, port 5174 in development).
//
// No fixed password: step 1 asks for the admin's email (and the captcha) and the server e-mails a one-time password;
// step 2 types that password. It works once and expires in about 10 minutes.
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { KeyRound, Mail, Crown, QrCode, Megaphone, ArrowRight, Loader2 } from 'lucide-react';
import ReCaptcha from '../components/ui/ReCaptcha';
import { useApp } from '../context/AppContext';
import { startAdminSession, getAdminSession, homeFor } from './adminAuth';
import { adminRequestCode, adminVerifyCode, restoreAdmin, errorMessage } from './adminApi';
import './AdminLogin.css';

const ROLES = [
  { icon: Crown, title: 'Main admin', text: 'All page data, local admins, website settings' },
  { icon: QrCode, title: 'Local admin — attendance', text: 'Scan member QR codes at events' },
  { icon: Megaphone, title: 'Local admin — event team', text: 'Hero posters and landing details' },
];

export default function AdminLogin() {
  const navigate = useNavigate();
  const { login } = useApp();
  const [step, setStep] = useState<'email' | 'code'>('email');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [human, setHuman] = useState(false);
  const [captchaToken, setCaptchaToken] = useState('');
  const [captchaKey, setCaptchaKey] = useState(0); // a captcha answer works once: a new widget is needed for every request
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    // a returning admin: the saved note plus a live API session (refresh cookie) goes straight in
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

  const resetCaptcha = () => {
    setHuman(false);
    setCaptchaToken('');
    setCaptchaKey((k) => k + 1);
  };

  /** Step 1 (and "send a new password"): the server e-mails a one-time password. */
  const sendCode = (e?: React.FormEvent) => {
    e?.preventDefault();
    setError('');
    if (!email.trim()) return setError('Enter your admin email.');
    if (!human) return setError('Please complete the reCAPTCHA check first.');
    setBusy(true);
    adminRequestCode(email.trim().toLowerCase(), captchaToken)
      .then((message) => {
        setNotice(message);
        setCode('');
        setStep('code');
      })
      .catch((err) => setError(errorMessage(err, 'Could not reach the server.')))
      .finally(() => {
        setBusy(false);
        resetCaptcha();
      });
  };

  /** Step 2: sign in with the password from the e-mail. */
  const signIn = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!code.trim()) return setError('Type the password from the e-mail.');
    setBusy(true);
    adminVerifyCode(email.trim().toLowerCase(), code.trim())
      .then((user) => {
        const s = startAdminSession(user);
        login(s.role);
        navigate(homeFor(s));
      })
      .catch((err) => setError(errorMessage(err, 'Could not reach the server.')))
      .finally(() => setBusy(false));
  };

  const back = () => {
    setStep('email');
    setCode('');
    setError('');
    setNotice('');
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
        {step === 'email' ? (
          <form className="al-card" onSubmit={sendCode} noValidate>
            <span className="al-lock">
              <Mail size={20} />
            </span>
            <h2>Admin sign in</h2>
            <p className="al-sub">There is no password to remember. We email you a one-time password each time you sign in.</p>

            <label className="al-field">
              <span>Admin email</span>
              <div>
                <Mail size={16} />
                <input type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@yourdomain.org" autoFocus />
              </div>
            </label>

            <ReCaptcha key={captchaKey} onVerified={(t) => (setHuman(true), setCaptchaToken(t))} onExpired={() => (setHuman(false), setCaptchaToken(''))} />

            {error && <p className="al-error" role="alert">{error}</p>}

            <button className="al-submit" disabled={busy}>
              {busy ? <Loader2 size={18} className="al-spin" /> : <>Send me a password <ArrowRight size={17} /></>}
            </button>
          </form>
        ) : (
          <form className="al-card" onSubmit={signIn} noValidate>
            <span className="al-lock">
              <KeyRound size={20} />
            </span>
            <h2>Check your email</h2>
            <p className="al-sub">{notice || `If ${email} belongs to an admin, a one-time password has been sent.`}</p>
            {import.meta.env.DEV && <p className="al-sub">Development: with no mail server set up, the email is printed in the backend’s terminal.</p>}

            <label className="al-field">
              <span>One-time password</span>
              <div>
                <KeyRound size={16} />
                <input
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  autoComplete="one-time-code"
                  inputMode="text"
                  autoCapitalize="characters"
                  spellCheck={false}
                  placeholder="K7QM4-XP92D"
                  autoFocus
                />
              </div>
            </label>

            {error && <p className="al-error" role="alert">{error}</p>}

            <button className="al-submit" disabled={busy}>
              {busy ? <Loader2 size={18} className="al-spin" /> : <>Sign in <ArrowRight size={17} /></>}
            </button>

            <div style={{ marginTop: 16 }}>
              <button type="button" onClick={back} style={{ background: 'none', border: 0, textDecoration: 'underline', cursor: 'pointer', color: 'inherit' }}>
                Need a new password, or a different email? Go back
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
