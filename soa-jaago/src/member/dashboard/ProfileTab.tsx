import { useEffect, useState } from 'react';
import { CircleCheck, Circle, QrCode, BookOpen, Bell } from 'lucide-react';
import QRCode from '../../components/ui/QRCode';
import ProfileCard from '../../components/ui/ProfileCard';
import { QrCodeIcon } from '@hugeicons/core-free-icons';
import { completionChecklist, completionPercent, attendancePayload } from '../memberAuth';
import type { MemberProfile } from '../memberAuth';
import { INTERESTS } from '../memberGames';
import { SKILLS, badgeFor } from '../memberImpact';
import { MEMBER_LABEL, useStored } from './shared';
import VouchCard from './VouchCard';
import { communityAccess } from '../communityAccess';
import type { DashCtx } from './shared';

/** Larger crop for the portrait card (Unsplash/Google URLs carry their size in the query). */
const portrait = (url: string) => url.replace(/w=\d+&h=\d+/, 'w=640&h=800').replace(/=s\d+-c$/, '=s800-c');

const NOTIFY_OPTIONS = [
  { key: 'missions', label: 'New missions matching my causes' },
  { key: 'reminders', label: 'Reminders before my registered events' },
  { key: 'verified', label: 'When a contribution is verified' },
  { key: 'community', label: 'Replies to my posts in Jaago Voices' },
];

export default function ProfileTab({ ctx }: { ctx: DashCtx }) {
  const { profile, stats } = ctx;
  const [draft, setDraft] = useState<MemberProfile>(profile);
  const [saved, setSaved] = useState(false);
  const [notify, setNotify] = useStored<Record<string, boolean>>('jaago_member_notify', { missions: true, reminders: true, verified: true, community: false });
  useEffect(() => setDraft(profile), [profile]);

  const checklist = completionChecklist(draft);
  const pct = completionPercent(draft);
  const dirty = JSON.stringify(draft) !== JSON.stringify(profile);
  const isStudent = draft.memberType === 'student';
  const t = badgeFor(profile);
  const set = <K extends keyof MemberProfile>(k: K, v: MemberProfile[K]) => setDraft((d) => ({ ...d, [k]: v }));
  const toggleIn = (k: 'interests' | 'skills', v: string) => {
    const cur = draft[k] ?? [];
    set(k, cur.includes(v) ? cur.filter((x) => x !== v) : [...cur, v]);
  };

  const save = () => {
    ctx.saveProfile(draft);
    setSaved(true);
    window.setTimeout(() => setSaved(false), 1800);
  };

  return (
    <div className="mdx-profile">
      <div className="mdp-profile-side">
        <ProfileCard
          className="mdp-profilecard"
          name={profile.name}
          title={`${MEMBER_LABEL[profile.memberType]} · ${t.current.name}`}
          handle={profile.jaagoId}
          status={`${stats.hours} verified hours · ${stats.missions} events attended`}
          contactText="My QR"
          contactIcon={QrCodeIcon}
          avatarUrl={portrait(profile.avatar)}
          iconUrl="/images/jaago-logo.png"
          theme="light"
          holo={0.6}
          glare={0.5}
          tiltStrength={10}
          parallax={8}
          radius={16}
          intro
          onContactClick={() => document.getElementById('mdp-qr-card')?.scrollIntoView({ behavior: 'smooth', block: 'center' })}
        />
      <aside className="mdx-idcard mdp-idcard" id="mdp-qr-card">
        <div className="mdp-idcard__band">
          <img src="/images/jaago-logo.png" alt="" />
          <span>SOA JAAGO · Member card</span>
        </div>
        <div className="mdx-qr">
          <QRCode value={attendancePayload(profile)} size={188} />
        </div>
        <div className="mdx-idcard__id">{profile.jaagoId}</div>
        <p className="mdx-idcard__note">
          <QrCode size={14} /> Show this at any JAAGO event. A local admin scans it to verify your attendance and hours.
        </p>
        <div className="mdx-idcard__stats">
          <div>
            <b>{stats.missions}</b>
            <span>Events</span>
          </div>
          <div>
            <b>{stats.hours}</b>
            <span>Hours</span>
          </div>
          <div>
            <b>{new Date(profile.joinedAt).toLocaleDateString('en-GB', { month: 'short', year: 'numeric' })}</b>
            <span>Joined</span>
          </div>
        </div>
      </aside>
      </div>

      <div className="mdx-profile__main">
        <section className="mdx-card mdx-complete">
          <div className="mdx-block__head">
            <h2>Profile completion</h2>
            <strong className="mdx-complete__pct">{pct}%</strong>
          </div>
          <div className="mdx-meter mdx-meter--lg">
            <span style={{ width: `${pct}%` }} />
          </div>
          <ul className="mdx-checklist">
            {checklist.map((c) => (
              <li key={c.key} className={c.done ? 'is-done' : ''}>
                {c.done ? <CircleCheck size={16} /> : <Circle size={16} />} {c.label}
              </li>
            ))}
          </ul>
          <p className="mdx-muted">A complete profile helps coordinators match you to the right missions and skill requests.</p>
        </section>

        <section className="mdx-card mdx-form">
          <h2>Personal details</h2>
          <div className="mdx-fields">
            <label>
              <span>Full name</span>
              <input value={draft.name} onChange={(e) => set('name', e.target.value)} />
            </label>
            <label>
              <span>Age</span>
              <input type="number" min={13} max={100} value={draft.age || ''} onChange={(e) => set('age', Number(e.target.value))} />
            </label>
            <label>
              <span>Profession</span>
              <input value={draft.profession} onChange={(e) => set('profession', e.target.value)} />
            </label>
            <label>
              <span>Mobile</span>
              <input inputMode="numeric" maxLength={10} value={draft.mobile} onChange={(e) => set('mobile', e.target.value.replace(/\D/g, ''))} />
            </label>
            {isStudent ? (
              <>
                <label>
                  <span>College</span>
                  <input value={draft.college ?? ''} onChange={(e) => set('college', e.target.value)} />
                </label>
                <label>
                  <span>Branch</span>
                  <input value={draft.branch ?? ''} onChange={(e) => set('branch', e.target.value)} />
                </label>
                <label>
                  <span>Semester you joined in</span>
                  <select
                    value={draft.semester ?? ''}
                    onChange={(e) => {
                      const sem = Number(e.target.value);
                      setDraft((d) => ({ ...d, semester: sem, year: `${Math.ceil(sem / 2)}${['st', 'nd', 'rd', 'th'][Math.min(3, Math.ceil(sem / 2) - 1)]} year` }));
                    }}
                  >
                    <option value="">Select</option>
                    {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
                      <option key={n} value={n}>
                        Semester {n}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  <span>SOA registration number</span>
                  <input
                    inputMode="numeric"
                    maxLength={10}
                    placeholder="10 digits, e.g. 2241016123"
                    value={draft.regNo ?? ''}
                    onChange={(e) => set('regNo', e.target.value.replace(/\D/g, ''))}
                  />
                </label>
              </>
            ) : (
              <label className="mdx-fields__wide">
                <span>Area / locality</span>
                <input value={draft.area ?? ''} onChange={(e) => set('area', e.target.value)} />
              </label>
            )}
            <label className="mdx-fields__wide">
              <span>One-line bio</span>
              <input maxLength={120} value={draft.bio ?? ''} placeholder="e.g. Engineering student who loves teaching maths" onChange={(e) => set('bio', e.target.value)} />
            </label>
            <label className="mdx-fields__wide">
              <span>Emergency contact (name & number)</span>
              <input value={draft.emergencyContact ?? ''} placeholder="e.g. Mother — 98XXXXXXXX" onChange={(e) => set('emergencyContact', e.target.value)} />
            </label>
          </div>

          <div className="mdx-interests">
            <span>Skills you can offer</span>
            <div>
              {SKILLS.map((s) => (
                <button key={s} type="button" className={(draft.skills ?? []).includes(s) ? 'is-on' : ''} onClick={() => toggleIn('skills', s)}>
                  {s}
                </button>
              ))}
            </div>
          </div>

          <div className="mdx-interests">
            <span>Causes you care about</span>
            <div>
              {INTERESTS.map((s) => (
                <button key={s} type="button" className={(draft.interests ?? []).includes(s) ? 'is-on' : ''} onClick={() => toggleIn('interests', s)}>
                  {s}
                </button>
              ))}
            </div>
          </div>

          <div className="mdx-form__foot">
            <span className="mdx-muted">
              <BookOpen size={13} /> {profile.email} · signed in with Google
            </span>
            <button className="mdx-btn" disabled={!dirty} onClick={save}>
              {saved ? 'Saved' : 'Save changes'}
            </button>
          </div>
        </section>

        <VouchCard access={communityAccess(profile, stats.missions, true)} myId={profile.jaagoId} onDone={(m) => ctx.notify('Vouch recorded', m)} />

        <section className="mdx-card">
          <h2 className="mdp-settings__title">
            <Bell size={16} /> Notification settings
          </h2>
          <ul className="mdp-settings">
            {NOTIFY_OPTIONS.map((o) => (
              <li key={o.key}>
                <span>{o.label}</span>
                <button
                  role="switch"
                  aria-checked={Boolean(notify[o.key])}
                  aria-label={o.label}
                  className={`mdp-switch ${notify[o.key] ? 'is-on' : ''}`}
                  onClick={() => setNotify((n) => ({ ...n, [o.key]: !n[o.key] }))}
                >
                  <span />
                </button>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}
