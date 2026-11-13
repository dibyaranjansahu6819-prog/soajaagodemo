// SOA JAAGO — Admin portal login (separate app, port 5174 in development).
import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Lock, Mail, Eye, EyeOff, ScanFace, ShieldCheck, Crown, QrCode, Megaphone, ArrowRight, Loader2 } from 'lucide-react';
import CaptchaCheck from '../components/ui/CaptchaCheck';
import { useApp } from '../context/AppContext';
import { checkCredentials, startAdminSession, getAdminSession, homeFor } from './adminAuth';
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
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [faceFor, setFaceFor] = useState<AdminAccount | null>(null);

  useEffect(() => {
    const s = getAdminSession();
    if (s) {
      login(s.role);
      navigate(homeFor(s));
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
      setError('Please complete the human check first.');
      return;
    }
    setBusy(true);
    window.setTimeout(() => {
      const r = checkCredentials(email, password);
      setBusy(false);
      if (!r.ok) {
        setError(r.error);
        return;
      }
      if (r.account.role === 'main-admin') setFaceFor(r.account);
      else finish(r.account);
    }, 500);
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
        {faceFor ? (
          <FaceStep name={faceFor.name} onDone={() => finish(faceFor)} onBack={() => setFaceFor(null)} />
        ) : (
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

            <CaptchaCheck onVerified={() => setHuman(true)} />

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

/** Third factor for the main admin. DEMO: camera preview + simulated match.
 *  PRODUCTION: verify a face template / passkey in a Supabase Edge Function. */
function FaceStep({ name, onDone, onBack }: { name: string; onDone: () => void; onBack: () => void }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [cam, setCam] = useState<'off' | 'on' | 'denied'>('off');
  const [state, setState] = useState<'idle' | 'scan' | 'ok'>('idle');

  useEffect(() => {
    let stream: MediaStream | null = null;
    if (navigator.mediaDevices?.getUserMedia) {
      navigator.mediaDevices
        .getUserMedia({ video: { facingMode: 'user' } })
        .then((s) => {
          stream = s;
          if (videoRef.current) videoRef.current.srcObject = s;
          setCam('on');
        })
        .catch(() => setCam('denied'));
    } else setCam('denied');
    return () => stream?.getTracks().forEach((t) => t.stop());
  }, []);

  const verify = () => {
    setState('scan');
    window.setTimeout(() => {
      setState('ok');
      window.setTimeout(onDone, 700);
    }, 1600);
  };

  return (
    <div className="al-card al-face">
      <span className="al-lock">
        <ScanFace size={20} />
      </span>
      <h2>Face verification</h2>
      <p className="al-sub">Step 3 of 3 for {name}. Look at the camera.</p>
      <div className={`al-face__view is-${state}`}>
        {cam === 'on' ? <video ref={videoRef} autoPlay muted playsInline /> : <ScanFace size={64} />}
        <i className="al-face__ring" />
        <i className="al-face__line" />
        {state === 'ok' && (
          <span className="al-face__ok">
            <ShieldCheck size={28} />
          </span>
        )}
      </div>
      {cam === 'denied' && <p className="al-note">Camera unavailable — demo mode will simulate the match.</p>}
      <button className="al-submit" onClick={verify} disabled={state !== 'idle'}>
        {state === 'idle' ? 'Verify my face' : state === 'scan' ? 'Matching…' : 'Verified'}
      </button>
      <button className="al-back" onClick={onBack} disabled={state !== 'idle'}>
        Use a different account
      </button>
    </div>
  );
}
