'use client';
// SOA JAAGO — first-time member onboarding (asked once, right after Google sign-in).
// Only the essentials; the rest is completed later from the profile.
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { GraduationCap, House, HandHeart, ArrowLeft, ArrowRight, Sparkles } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import MemberCaptcha from '../components/ui/MemberCaptcha';
import AuroraBackground from '../components/ui/AuroraBackground';
import { completeOnboarding, useSession, type MemberType } from '../member/memberAuth';
import { errorMessage, ApiError } from '../lib/api';
import './OnboardingPage.css';

const TYPES: { key: MemberType; icon: LucideIcon; title: string; desc: string }[] = [
  { key: 'student', icon: GraduationCap, title: 'Student', desc: 'College or school student' },
  { key: 'local', icon: House, title: 'Local resident', desc: 'Living in or near Bhubaneswar' },
  { key: 'volunteer', icon: HandHeart, title: 'Volunteer', desc: 'Professional or anyone who wants to help' },
];

const PROFESSIONS = ['Working professional', 'Self-employed', 'Homemaker', 'Teacher', 'Healthcare worker', 'Retired', 'Other'];
const SEMESTERS = [1, 2, 3, 4, 5, 6, 7, 8];

export default function OnboardingPage() {
  const navigate = useNavigate();
  const session = useSession();
  const account = session.pending;
  const [step, setStep] = useState<1 | 2>(1);
  const [memberType, setMemberType] = useState<MemberType | null>(null);

  const [name, setName] = useState('');
  const [age, setAge] = useState('');
  const [profession, setProfession] = useState('');
  const [mobile, setMobile] = useState('');
  const [college, setCollege] = useState('');
  const [branch, setBranch] = useState('');
  const [semester, setSemester] = useState('');
  const [area, setArea] = useState('');
  const [regNo, setRegNo] = useState('');
  const [captchaToken, setCaptchaToken] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  // Onboarding only makes sense right after Google sign-in
  useEffect(() => {
    if (session.status === 'out') navigate('/login', { replace: true });
    else if (session.status === 'in') navigate('/dashboard', { replace: true });
  }, [session.status, navigate]);
  useEffect(() => {
    if (account && !name) setName(account.name);
  }, [account, name]);

  const pickType = (t: MemberType) => {
    setMemberType(t);
    setProfession(t === 'student' ? 'Student' : '');
    setStep(2);
  };

  const ageNum = Number(age);
  const valid =
    name.trim().length > 1 &&
    ageNum >= 13 &&
    ageNum <= 100 &&
    profession &&
    /^\d{10}$/.test(mobile) &&
    /^[A-Za-z0-9]+$/.test(regNo) &&
    Boolean(captchaToken) &&
    (memberType === 'student' ? college.trim() && branch.trim() && semester : area.trim());

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!valid || !memberType || busy) return;
    setBusy(true);
    setError('');
    setFieldErrors({});
    try {
      await completeOnboarding({
        type: memberType,
        name: name.trim(),
        age: ageNum,
        profession,
        mobile,
        college: memberType === 'student' ? college.trim() : '',
        branch: memberType === 'student' ? branch.trim() : '',
        semester: memberType === 'student' ? Number(semester) : 1,
        regNo,
        area: memberType !== 'student' ? area.trim() : undefined,
        captchaToken,
      });
      navigate('/dashboard?welcome=1');
    } catch (err) {
      setError(errorMessage(err, 'Could not create your profile.'));
      if (err instanceof ApiError && err.fields) {
        const flat: Record<string, string> = {};
        Object.entries(err.fields).forEach(([k, v]) => (flat[k] = Array.isArray(v) ? v[0] : String(v)));
        setFieldErrors(flat);
      }
      setCaptchaToken(''); // one-time token
      setBusy(false);
    }
  };

  return (
    <AuroraBackground className="onboarding-page aurora-bg--vivid">
      <div className="onboarding-card ob-v2">
        <div className="onboarding-logo">
          <img src="/images/jaago-logo.png" alt="JAAGO" style={{ width: 40, height: 40, borderRadius: 10, objectFit: 'contain' }} />
          <span className="onboarding-logo-text">JAAGO</span>
          <span className="ob-steps" aria-label={`Step ${step} of 2`}>
            <i className={step >= 1 ? 'is-on' : ''} />
            <i className={step >= 2 ? 'is-on' : ''} />
          </span>
        </div>

        {step === 1 && (
          <>
            <h1 className="onboarding-title">Welcome{account?.name ? `, ${account.name.split(' ')[0]}` : ''}! How are you joining?</h1>
            <p className="onboarding-subtitle">This shapes the missions and challenges we show you. Takes about 30 seconds.</p>
            <div className="ob-types">
              {TYPES.map(({ key, icon: Icon, title, desc }) => (
                <button key={key} type="button" className={`ob-type${memberType === key ? ' is-on' : ''}`} onClick={() => pickType(key)}>
                  <span className="ob-type__icon">
                    <Icon size={22} />
                  </span>
                  <strong>{title}</strong>
                  <span>{desc}</span>
                </button>
              ))}
            </div>
          </>
        )}

        {step === 2 && memberType && (
          <form className="onboarding-form" onSubmit={submit}>
            <button type="button" className="ob-back" onClick={() => setStep(1)}>
              <ArrowLeft size={15} /> Change ({TYPES.find((t) => t.key === memberType)?.title})
            </button>
            <h1 className="onboarding-title">A few essentials</h1>

            <div className="onboarding-row">
              <div className="onboarding-field">
                <label htmlFor="ob-name">Full name</label>
                <input id="ob-name" value={name} onChange={(e) => setName(e.target.value)} required />
              </div>
              <div className="onboarding-field">
                <label htmlFor="ob-age">Age</label>
                <input id="ob-age" type="number" inputMode="numeric" min={13} max={100} value={age} onChange={(e) => setAge(e.target.value)} placeholder="e.g. 20" required />
              </div>
            </div>

            <div className="onboarding-row">
              <div className="onboarding-field">
                <label htmlFor="ob-prof">Profession</label>
                {memberType === 'student' ? (
                  <input id="ob-prof" value="Student" disabled />
                ) : (
                  <select id="ob-prof" value={profession} onChange={(e) => setProfession(e.target.value)} required>
                    <option value="" disabled>
                      Select
                    </option>
                    {PROFESSIONS.map((p) => (
                      <option key={p}>{p}</option>
                    ))}
                  </select>
                )}
              </div>
              <div className="onboarding-field">
                <label htmlFor="ob-mobile">Mobile</label>
                <div className="onboarding-phone-row">
                  <div className="onboarding-phone-prefix">+91</div>
                  <input
                    id="ob-mobile"
                    className="onboarding-phone-input"
                    type="tel"
                    inputMode="numeric"
                    maxLength={10}
                    value={mobile}
                    onChange={(e) => setMobile(e.target.value.replace(/\D/g, ''))}
                    placeholder="10-digit number"
                    required
                  />
                </div>
              </div>
            </div>

            <div className="onboarding-field">
              <label htmlFor="ob-reg">{memberType === 'student' ? 'SOA registration number' : 'Registration / ID number'}</label>
              <input
                id="ob-reg"
                autoCapitalize="characters"
                autoComplete="off"
                value={regNo}
                onChange={(e) => setRegNo(e.target.value.replace(/[^A-Za-z0-9]/g, '').toUpperCase())}
                placeholder="Letters and numbers, e.g. 2241016123"
                required
              />
              {fieldErrors.regNo && <small role="alert">{fieldErrors.regNo}</small>}
            </div>

            {memberType === 'student' ? (
              <>
                <div className="onboarding-field">
                  <label htmlFor="ob-college">College</label>
                  <input id="ob-college" list="ob-colleges" value={college} onChange={(e) => setCollege(e.target.value)} placeholder="e.g. SOA ITER" required />
                  <datalist id="ob-colleges">
                    <option value="SOA ITER" />
                    <option value="SOA IMS & SUM Hospital" />
                    <option value="SOA IBCS" />
                    <option value="SOA SNS" />
                  </datalist>
                </div>
                <div className="onboarding-row">
                  <div className="onboarding-field">
                    <label htmlFor="ob-branch">Branch / course</label>
                    <input id="ob-branch" value={branch} onChange={(e) => setBranch(e.target.value)} placeholder="e.g. B.Tech CSE" required />
                  </div>
                  <div className="onboarding-field">
                    <label htmlFor="ob-year">Current semester</label>
                    <select id="ob-year" value={semester} onChange={(e) => setSemester(e.target.value)} required>
                      <option value="" disabled>
                        Select
                      </option>
                      {SEMESTERS.map((n) => (
                        <option key={n} value={n}>
                          Semester {n}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </>
            ) : (
              <div className="onboarding-field">
                <label htmlFor="ob-area">Your area / locality</label>
                <input id="ob-area" value={area} onChange={(e) => setArea(e.target.value)} placeholder="e.g. Khandagiri, Bhubaneswar" required />
              </div>
            )}

            <MemberCaptcha key={error || 'c'} onVerified={setCaptchaToken} onExpired={() => setCaptchaToken('')} />
            {error && (
              <p className="ob-note" role="alert" style={{ color: 'var(--danger, #b91c1c)' }}>
                {error}
              </p>
            )}
            <button type="submit" className="ob-submit" disabled={!valid || busy}>
              <Sparkles size={17} /> {busy ? 'Creating your profile…' : 'Create my profile'} <ArrowRight size={17} />
            </button>
            <p className="ob-note">You can add your photo, skills and area later from your profile.</p>
          </form>
        )}
      </div>
    </AuroraBackground>
  );
}
