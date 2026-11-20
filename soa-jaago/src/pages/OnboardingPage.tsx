'use client';
// SOA JAAGO — first-time member onboarding (asked once, right after Google sign-in).
// Only the essentials; everything else is optional and completed later from the
// profile (which earns +10 JAAGO score when 100% complete).
import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { GraduationCap, House, HandHeart, ArrowLeft, ArrowRight, Sparkles } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  pendingGoogleAccount,
  saveProfile,
  makeJaagoId,
  type MemberType,
  type GoogleAccount,
} from '../member/memberAuth';
import './OnboardingPage.css';

const TYPES: { key: MemberType; icon: LucideIcon; title: string; desc: string }[] = [
  { key: 'student', icon: GraduationCap, title: 'Student', desc: 'College or school student' },
  { key: 'local', icon: House, title: 'Local resident', desc: 'Living in or near Bhubaneswar' },
  { key: 'volunteer', icon: HandHeart, title: 'Volunteer', desc: 'Professional or anyone who wants to help' },
];

const PROFESSIONS = ['Working professional', 'Self-employed', 'Homemaker', 'Teacher', 'Healthcare worker', 'Retired', 'Other'];
const SEMESTERS = [1, 2, 3, 4, 5, 6, 7, 8];
const yearOf = (sem: number) => `${Math.ceil(sem / 2)}${['st', 'nd', 'rd', 'th'][Math.min(3, Math.ceil(sem / 2) - 1)]} year`;

export default function OnboardingPage() {
  const navigate = useNavigate();
  const { login } = useApp();
  const [account, setAccount] = useState<GoogleAccount | null>(null);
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

  // Onboarding only makes sense right after Google sign-in
  useEffect(() => {
    const acc = pendingGoogleAccount();
    if (!acc) {
      navigate('/login', { replace: true });
      return;
    }
    setAccount(acc);
    setName(acc.name);
  }, [navigate]);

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
    (memberType === 'student' ? college.trim() && branch.trim() && semester : area.trim());

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!valid || !account || !memberType) return;
    saveProfile({
      id: `m-${Date.now()}`,
      jaagoId: makeJaagoId(),
      name: name.trim(),
      email: account.email,
      avatar: account.avatar,
      memberType,
      age: ageNum,
      profession,
      mobile,
      college: memberType === 'student' ? college.trim() : undefined,
      branch: memberType === 'student' ? branch.trim() : undefined,
      year: memberType === 'student' ? yearOf(Number(semester)) : undefined,
      semester: memberType === 'student' ? Number(semester) : undefined,
      area: memberType !== 'student' ? area.trim() : undefined,
      joinedAt: new Date().toISOString(),
      score: 0, // legacy field — there is no JAAGO score
      profileBonusClaimed: false,
    });
    try {
      localStorage.removeItem('jaago_google_account');
    } catch {
      /* ignore */
    }
    login('member');
    navigate('/dashboard?welcome=1');
  };

  return (
    <div className="onboarding-page">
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
            <h1 className="onboarding-title">Welcome{account ? `, ${account.name.split(' ')[0]}` : ''}! How are you joining?</h1>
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

            <button type="submit" className="ob-submit" disabled={!valid}>
              <Sparkles size={17} /> Create my profile · +50 JAAGO Score <ArrowRight size={17} />
            </button>
            <p className="ob-note">You can add the rest (interests, bio, emergency contact) later from your profile — and earn +10 more.</p>
          </form>
        )}
      </div>
    </div>
  );
}
