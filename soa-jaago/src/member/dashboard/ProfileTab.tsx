import { useEffect, useState } from 'react';
import { CircleCheck, Circle, QrCode, BookOpen, Bell, Camera, Trash2 } from 'lucide-react';
import QRCode from '../../components/ui/QRCode';
import ProfileCard from '../../components/ui/ProfileCard';
import { QrCodeIcon } from '@hugeicons/core-free-icons';
import { completionChecklist, completionPercent, updateProfile, uploadAvatar, removeAvatar } from '../memberAuth';
import { useMemberQr } from '../useMemberQr';
import { apiGet, apiPost, errorMessage } from '../../lib/api';
import { useApi } from '../../lib/useApi';
import type { MemberProfile } from '../memberAuth';
import { SKILLS, badgeFor } from '../memberImpact';
import { MEMBER_LABEL } from './shared';
import VouchCard from './VouchCard';
import AvatarCropper from './AvatarCropper';
import type { DashCtx } from './shared';

/** Larger crop for the portrait card (Unsplash/Google URLs carry their size in the query). */
const portrait = (url: string) => url.replace(/w=\d+&h=\d+/, 'w=640&h=800').replace(/=s\d+-c$/, '=s800-c');

interface NotificationRow {
  id: number;
  title: string;
  body: string;
  read: boolean;
  createdAt: string;
}

/** The member's own notifications (member/notifications/): newest first, tap one to mark it read. */
function NotificationsCard() {
  const s = useApi<{ results: NotificationRow[]; unreadCount: number }>('member/notifications', () => apiGet('member/notifications/'));
  const [items, setItems] = useState<NotificationRow[] | null>(null);
  useEffect(() => {
    if (s.data) setItems(s.data.results);
  }, [s.data]);
  const list = items ?? [];
  const unread = list.filter((n) => !n.read).length;
  const markRead = async (n: NotificationRow) => {
    if (n.read) return;
    setItems((cur) => (cur ?? []).map((x) => (x.id === n.id ? { ...x, read: true } : x)));
    try {
      await apiPost(`member/notifications/${n.id}/read/`);
    } catch {
      /* it will show as unread again after a reload */
    }
  };
  const markAll = async () => {
    setItems((cur) => (cur ?? []).map((x) => ({ ...x, read: true })));
    try {
      await apiPost('member/notifications/read-all/');
    } catch {
      /* ignore */
    }
  };
  return (
    <section className="mdx-card">
      <h2 className="mdp-settings__title">
        <Bell size={16} /> Notifications {unread > 0 && <em>{unread} new</em>}
      </h2>
      {s.loading && <p className="mdx-muted">Loading…</p>}
      {!s.loading && list.length === 0 && <p className="mdx-muted">Nothing yet — verifications, vouches and updates will show up here.</p>}
      <ul className="mdp-settings">
        {list.map((n) => (
          <li key={n.id} style={{ opacity: n.read ? 0.65 : 1 }}>
            <span>
              <b>{n.title}</b>
              <br />
              <small>{n.body}</small>
            </span>
            {!n.read && (
              <button className="mdp-link" onClick={() => void markRead(n)}>
                Mark read
              </button>
            )}
          </li>
        ))}
      </ul>
      {unread > 1 && (
        <button className="mdp-link" onClick={() => void markAll()}>
          Mark all read
        </button>
      )}
    </section>
  );
}

export default function ProfileTab({ ctx }: { ctx: DashCtx }) {
  const { profile, stats } = ctx;
  const [draft, setDraft] = useState<MemberProfile>(profile);
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [cropFile, setCropFile] = useState<File | null>(null);
  const qr = useMemberQr();
  useEffect(() => setDraft(profile), [profile]);

  const checklist = completionChecklist(draft);
  const pct = completionPercent(draft);
  const dirty = JSON.stringify(draft) !== JSON.stringify(profile);
  const isStudent = draft.memberType === 'student';
  const t = badgeFor(profile);
  const set = <K extends keyof MemberProfile>(k: K, v: MemberProfile[K]) => setDraft((d) => ({ ...d, [k]: v }));
  const toggleIn = (k: 'skills', v: string) => {
    const cur = draft[k] ?? [];
    set(k, cur.includes(v) ? cur.filter((x) => x !== v) : [...cur, v]);
  };

  // what a member can change: name, age, profession, registration number, semester, mobile, college, branch, area, skills
  const save = async () => {
    setBusy(true);
    setError('');
    try {
      await updateProfile({
        name: draft.name.trim(),
        age: draft.age || undefined,
        profession: draft.profession.trim() || undefined,
        regNo: draft.regNo || undefined,
        semester: draft.semester,
        mobile: draft.mobile,
        college: draft.college ?? '',
        branch: draft.branch ?? '',
        area: draft.area ?? '',
        skills: draft.skills ?? [],
      });
      setSaved(true);
      window.setTimeout(() => setSaved(false), 1800);
    } catch (e) {
      setError(errorMessage(e, 'Could not save your profile.'));
    } finally {
      setBusy(false);
    }
  };

  // choosing a photo opens the square cropper; only the cropped picture is uploaded
  const changePhoto = (file: File | undefined) => {
    if (!file) return;
    setError('');
    setCropFile(file);
  };

  const uploadCropped = async (cropped: File) => {
    try {
      await uploadAvatar(cropped);
    } catch (e) {
      throw new Error(errorMessage(e, 'Could not upload that photo.'));
    }
    setCropFile(null);
    ctx.notify('Photo updated', 'Your new profile photo is saved.');
  };

  return (
    <div className="mdx-profile">
      {/* no photo yet: the card shows the JAAGO logo on the colour of the member's semester badge */}
      <div className="mdp-profile-side" style={{ '--badge': t.current.color } as React.CSSProperties}>
        <ProfileCard
          className={`mdp-profilecard${profile.avatar.endsWith('jaago-logo.png') ? ' is-logo' : ''}`}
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
          {qr.payload ? <QRCode value={qr.payload} size={188} /> : <p className="mdx-muted">{qr.error ?? 'Loading your code…'}</p>}
        </div>
        <div className="mdx-idcard__id">{profile.jaagoId}</div>
        {qr.code && (
          <p className="mdx-idcard__note">
            Code <b>{qr.code}</b> · changes in {qr.secondsLeft}s — a screenshot goes stale in seconds.
          </p>
        )}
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
              <input inputMode="numeric" maxLength={15} value={draft.mobile} onChange={(e) => set('mobile', e.target.value.replace(/\D/g, ''))} />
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
                      setDraft((d) => ({ ...d, semester: sem }));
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
                    value={draft.regNo ?? ''}
                    onChange={(e) => set('regNo', e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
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
              <span>Profile photo</span>
              <span style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                <label className="mdp-link" style={{ cursor: 'pointer' }}>
                  <Camera size={14} /> Upload a photo
                  <input
                    type="file"
                    accept="image/*"
                    hidden
                    onChange={(e) => {
                      changePhoto(e.target.files?.[0]);
                      e.target.value = ''; // so choosing the same file again still opens the cropper
                    }}
                  />
                </label>
                <button type="button" className="mdp-link" onClick={() => void removeAvatar().catch((e) => setError(errorMessage(e)))}>
                  <Trash2 size={14} /> Remove
                </button>
              </span>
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

          <div className="mdx-form__foot">
            <span className="mdx-muted">
              <BookOpen size={13} /> {profile.email} · signed in with Google
            </span>
            {error && (
              <span role="alert" style={{ color: 'var(--danger, #b91c1c)' }}>
                {error}
              </span>
            )}
            <button className="mdx-btn" disabled={!dirty || busy} onClick={() => void save()}>
              {busy ? 'Saving…' : saved ? 'Saved' : 'Save changes'}
            </button>
          </div>
        </section>

        <VouchCard myId={profile.jaagoId} onDone={(m) => ctx.notify('Vouch recorded', m)} />

        <NotificationsCard />
      </div>
      {cropFile && <AvatarCropper file={cropFile} onCancel={() => setCropFile(null)} onSave={uploadCropped} />}
    </div>
  );
}
