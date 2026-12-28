'use client';
// SOA JAAGO — Member sign-in (members only: students, local residents, volunteers).
// Admins sign in on the separate admin portal (see README → "Admin portal").
import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { GraduationCap, House, HandHeart, ArrowLeft, Loader2, ShieldCheck, Quote, CircleCheck } from 'lucide-react';
import MemberCaptcha from '../components/ui/MemberCaptcha';
import GoogleSignInButton from '../components/ui/GoogleSignInButton';
import AuroraBackground from '../components/ui/AuroraBackground';
import { signInWithGoogle, useSession } from '../member/memberAuth';
import { errorMessage } from '../lib/api';
import { useStats, statText, type SiteStats } from '../lib/publicData';
import { NOT_UPDATED } from '../lib/demoContent';
import './LoginPage.css';

const WHO = [
  { icon: GraduationCap, label: 'Students' },
  { icon: House, label: 'Local residents' },
  { icon: HandHeart, label: 'Volunteers' },
];

const PERKS = ['Register for missions & events', 'Donate items and offer your skills', 'Post and reply in Jaago Voices', 'Verified hours, certificates & rewards'];

/** Real JAAGO field photo (public/images/helix). */
const HERO_PHOTO = '/images/helix/SaveClip.App_621644391_18119353207581621_5427761722700010897_n.webp';

export default function LoginPage() {
  const navigate = useNavigate();
  const session = useSession();
  const { data: stats, empty: noStats } = useStats();
  const n = (key: keyof SiteStats, sample = false) =>
    statText(stats, noStats, key, { sample, fmt: (v) => (v > 0 ? `${v.toLocaleString('en-IN')}+` : '—') });
  const [captchaToken, setCaptchaToken] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  // already signed in (or signed in but not onboarded yet): skip the form
  useEffect(() => {
    if (session.status === 'in') navigate('/dashboard', { replace: true });
    else if (session.status === 'onboarding') navigate('/onboarding', { replace: true });
  }, [session.status, navigate]);

  const handleGoogle = async (idToken: string) => {
    if (!captchaToken || busy) return;
    setBusy(true);
    setError('');
    try {
      const kind = await signInWithGoogle(idToken, captchaToken);
      navigate(kind === 'returning' ? '/dashboard' : '/onboarding');
    } catch (e) {
      setError(errorMessage(e, 'Sign-in failed. Please try again.'));
      setCaptchaToken(''); // a captcha token works once
      setBusy(false);
    }
  };

  return (
    <div className="lp">
      {/* ===== Visual panel ===== */}
      <aside className="lp-visual">
        <img className="lp-visual__photo" src={HERO_PHOTO} alt="Children at a JAAGO awareness session" />
        <div className="lp-visual__shade" aria-hidden="true" />

        <div className="lp-visual__top">
          <Link to="/" className="lp-brand">
            <img src="/images/jaago-logo.png" alt="" />
            <span>
              <strong>SOA JAAGO</strong>
              <small>उद्धरेदात्मनात्मानम्</small>
            </span>
          </Link>
        </div>

        <div className="lp-visual__copy">
          <span className="lp-eyebrow">Student-led social movement</span>
          <h1>
            Small acts create <span>lasting change.</span>
          </h1>
          <figure className="lp-quote">
            <Quote size={18} />
            <blockquote>उद्धरेदात्मनात्मानम् — lift yourself by your own effort, and lift others with you.</blockquote>
            <figcaption>— The JAAGO motto, from the Bhagavad Gita (6.5)</figcaption>
          </figure>
          <dl className="lp-stats">
            <div>
              <dt className={n('activeVolunteers', true) === NOT_UPDATED ? 'is-blank' : undefined}>{n('activeVolunteers', true)}</dt>
              <dd>Active volunteers</dd>
            </div>
            <div>
              <dt className={n('treesPlanted') === NOT_UPDATED ? 'is-blank' : undefined}>{n('treesPlanted')}</dt>
              <dd>Trees planted</dd>
            </div>
            <div>
              <dt className={n('missionsCompleted') === NOT_UPDATED ? 'is-blank' : undefined}>{n('missionsCompleted')}</dt>
              <dd>Missions completed</dd>
            </div>
          </dl>
        </div>
      </aside>

      {/* ===== Form panel ===== */}
      <AuroraBackground className="lp-form aurora-bg--vivid" role="main">
        <div className="lp-card">
          <Link to="/" className="lp-back">
            <ArrowLeft size={15} /> Back to home
          </Link>

          <div className="lp-card__head">
            <img src="/images/jaago-logo.png" alt="" className="lp-card__logo" />
            <h2>Sign in to JAAGO</h2>
            <p>One account for everything you do with JAAGO — new members are set up in about 30 seconds.</p>
          </div>

          <div className="lp-who" aria-label="Who can join">
            {WHO.map(({ icon: Icon, label }) => (
              <span key={label}>
                <Icon size={15} /> {label}
              </span>
            ))}
          </div>

          <ol className="lp-steps">
            <li className={captchaToken ? 'is-done' : ''}>
              <span className="lp-step-n">{captchaToken ? <CircleCheck size={16} /> : 1}</span>
              <div>
                <span className="lp-step-label">Verify you're human</span>
                <MemberCaptcha key={error || 'c'} onVerified={setCaptchaToken} onExpired={() => setCaptchaToken('')} />
              </div>
            </li>
            <li>
              <span className="lp-step-n">2</span>
              <div>
                <span className="lp-step-label">Continue with your Google account</span>
{busy ? (
                  <span className="lp-google" aria-live="polite">
                    <Loader2 size={18} className="lp-spin" /> Signing you in…
                  </span>
                ) : (
                  <GoogleSignInButton onCredential={handleGoogle} disabled={!captchaToken} />
                )}
                {error && (
                  <p className="lp-fine" role="alert" style={{ color: 'var(--danger, #b91c1c)' }}>
                    {error}
                  </p>
                )}
              </div>
            </li>
          </ol>

          <ul className="lp-perks">
            {PERKS.map((p) => (
              <li key={p}>
                <CircleCheck size={15} /> {p}
              </li>
            ))}
          </ul>

          <p className="lp-fine">
            <ShieldCheck size={14} /> We only use your name, email and photo from Google. Returning members go straight to
            their dashboard.
          </p>
        </div>
      </AuroraBackground>
    </div>
  );
}
