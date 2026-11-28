'use client';
// SOA JAAGO — member session, backed by the Django API.
//
// Sign-in: Google Identity Services gives an ID token → POST auth/google/ (with the captcha token) →
// the backend returns an access token (kept in memory, see lib/api.ts) and sets the HttpOnly refresh
// cookie. New members then finish onboarding (POST member/onboarding/). On every page load the session
// is picked back up from the refresh cookie.
import { useSyncExternalStore } from 'react';
import {
  api,
  apiGet,
  apiPatch,
  apiPost,
  mediaUrl,
  restoreSession,
  setAccessToken,
  signOutRequest,
  ApiError,
} from '../lib/api';
import { clearApiCache } from '../lib/useApi';
import { resetLearning } from './learningStore';

export type MemberType = 'student' | 'local' | 'volunteer';

export interface MemberProfile {
  /** numeric backend id, as a string */
  id: string;
  /** Public member ID printed under the attendance QR, e.g. JG-2026-0042 */
  jaagoId: string;
  name: string;
  email: string;
  avatar: string;
  memberType: MemberType;
  age: number;
  profession: string;
  mobile: string;
  // Student
  college?: string;
  branch?: string;
  year?: string;
  /** Current semester (1–8) as entered by the student; drives the semester badge */
  semester?: number;
  /** SOA registration number (letters and digits) — required to post in Jaago Voices */
  regNo?: string;
  // Local / volunteer
  area?: string;
  /** Skills offered for skill-based volunteering */
  skills?: string[];
  joinedAt: string;
  // The backend keeps no bio, interests or emergency contact: these stay optional and unused.
  bio?: string;
  interests?: string[];
  emergencyContact?: string;
  /** Legacy field — there is no JAAGO score; always 0. */
  score: number;
  profileBonusClaimed: boolean;
}

/** Shape of GET member/profile/ (Person 1's camelCased response). */
interface ApiProfile {
  id: number;
  jaagoId: string;
  name: string;
  email: string;
  semester: number;
  joinedAt: string;
  regNo: string;
  mobile: string;
  avatar: string | null;
  college: string;
  branch: string;
  area: string;
  skills: string[];
  type: MemberType;
  age: number | null;
  profession: string;
}

export function profileFromApi(p: ApiProfile): MemberProfile {
  const sem = p.semester || 1;
  return {
    id: String(p.id),
    jaagoId: p.jaagoId,
    name: p.name,
    email: p.email,
    avatar: mediaUrl(p.avatar) || '/images/jaago-logo.png',
    memberType: p.type || 'student',
    age: p.age ?? 0,
    profession: p.profession || '',
    mobile: p.mobile,
    college: p.college || undefined,
    branch: p.branch || undefined,
    year: p.type === 'student' ? `${Math.ceil(sem / 2)}` : undefined,
    semester: sem,
    regNo: p.regNo || undefined,
    area: p.area || undefined,
    skills: p.skills ?? [],
    joinedAt: p.joinedAt,
    score: 0,
    profileBonusClaimed: false,
  };
}

// ---------------------------------------------------------------- session store

export type SessionStatus = 'loading' | 'out' | 'onboarding' | 'in';

export interface SessionState {
  status: SessionStatus;
  profile: MemberProfile | null;
  /** Name and photo from Google, shown on the onboarding screen */
  pending: { name: string; email: string } | null;
}

let state: SessionState = { status: 'loading', profile: null, pending: null };
const subs = new Set<() => void>();
const SERVER_STATE: SessionState = { status: 'loading', profile: null, pending: null };

function set(next: Partial<SessionState>) {
  state = { ...state, ...next };
  subs.forEach((f) => f());
}

export const getSession = () => state;
export const getProfile = () => state.profile;
export const isSignedIn = () => state.status === 'in';

/** React hook: re-renders on sign-in / sign-out. Starts the one-time session restore. */
export function useSession(): SessionState {
  const s = useSyncExternalStore(
    (cb) => {
      subs.add(cb);
      return () => subs.delete(cb);
    },
    () => state,
    () => SERVER_STATE,
  );
  if (typeof window !== 'undefined' && s.status === 'loading') void initSession();
  return s;
}

let initStarted = false;
/** Pick the session up from the refresh cookie (once per page load). */
export async function initSession() {
  if (initStarted) return;
  initStarted = true;
  const ok = await restoreSession();
  if (!ok) return set({ status: 'out', profile: null });
  await loadAfterLogin();
}

async function loadAfterLogin() {
  try {
    const me = await apiGet<{ needsOnboarding: boolean; name: string; email: string; role: string }>('auth/me/');
    if (me.role !== 'member') {
      // an admin session does not belong on the member site
      await signOutRequest();
      return set({ status: 'out', profile: null });
    }
    if (me.needsOnboarding) return set({ status: 'onboarding', profile: null, pending: { name: me.name, email: me.email } });
    const profile = profileFromApi(await apiGet<ApiProfile>('member/profile/'));
    set({ status: 'in', profile, pending: null });
  } catch {
    setAccessToken(null);
    set({ status: 'out', profile: null });
  }
}

/** Reload the profile from the server (after an edit). */
export async function refreshProfile() {
  const profile = profileFromApi(await apiGet<ApiProfile>('member/profile/'));
  set({ profile });
  return profile;
}

// ---------------------------------------------------------------- sign in / out

/** Exchange a Google ID token (and the captcha token) for a JAAGO session. Returns whether onboarding is next. */
export async function signInWithGoogle(idToken: string, captchaToken: string): Promise<'returning' | 'new'> {
  const res = await api<{ accessToken: string; needsOnboarding: boolean; user: { name: string; email: string } }>('auth/google/', {
    method: 'POST',
    body: { idToken, captchaToken },
    anonymous: true,
  });
  setAccessToken(res.accessToken);
  initStarted = true;
  if (res.needsOnboarding) {
    set({ status: 'onboarding', profile: null, pending: { name: res.user.name, email: res.user.email } });
    return 'new';
  }
  await loadAfterLogin();
  return state.status === 'in' ? 'returning' : 'new';
}

export interface OnboardingInput {
  type: MemberType;
  name: string;
  age: number;
  profession: string;
  mobile: string;
  college: string;
  branch: string;
  semester: number;
  regNo: string;
  captchaToken: string;
  area?: string;
}

export async function completeOnboarding(input: OnboardingInput) {
  const { area, ...body } = input;
  await apiPost('member/onboarding/', body);
  if (area) {
    try {
      await apiPatch('member/profile/', { area });
    } catch {
      /* area can be added later from the profile */
    }
  }
  await refreshProfile();
  set({ status: 'in', pending: null });
}

export interface ProfileEdit {
  name?: string;
  age?: number;
  profession?: string;
  regNo?: string;
  semester?: number;
  mobile?: string;
  college?: string;
  branch?: string;
  area?: string;
  skills?: string[];
}

export async function updateProfile(edit: ProfileEdit) {
  const profile = profileFromApi(await apiPatch<ApiProfile>('member/profile/', edit));
  set({ profile });
  return profile;
}

export async function uploadAvatar(file: File) {
  const form = new FormData();
  form.append('avatar', file);
  const profile = profileFromApi(await api<ApiProfile>('member/profile/avatar/', { method: 'PUT', body: form, raw: true }));
  set({ profile });
  return profile;
}

export async function removeAvatar() {
  const profile = profileFromApi(await api<ApiProfile>('member/profile/avatar/', { method: 'DELETE' }));
  set({ profile });
  return profile;
}

export async function signOut() {
  await signOutRequest();
  clearApiCache();
  resetLearning();
  initStarted = true;
  set({ status: 'out', profile: null, pending: null });
}

export const isApiError = (e: unknown): e is ApiError => e instanceof ApiError;

// ---------------------------------------------------------------- profile helpers

/** Fields that count toward profile completion (only what the backend stores). */
export function completionChecklist(p: MemberProfile) {
  const isStudent = p.memberType === 'student';
  return [
    { key: 'name', label: 'Name', done: Boolean(p.name) },
    { key: 'age', label: 'Age', done: p.age > 0 },
    { key: 'profession', label: 'Profession', done: Boolean(p.profession) },
    { key: 'mobile', label: 'Mobile number', done: /^\d{10,15}$/.test(p.mobile) },
    isStudent
      ? { key: 'college', label: 'College, branch & semester', done: Boolean(p.college && p.branch && p.semester) }
      : { key: 'area', label: 'Your area / locality', done: Boolean(p.area) },
    { key: 'regNo', label: 'Registration number (for Jaago Voices)', done: /^[A-Za-z0-9]+$/.test(p.regNo ?? '') },
    { key: 'photo', label: 'Profile photo', done: Boolean(p.avatar) && !p.avatar.endsWith('jaago-logo.png') },
    { key: 'skills', label: 'Skills you can offer', done: (p.skills?.length ?? 0) > 0 },
  ];
}

export function completionPercent(p: MemberProfile) {
  const list = completionChecklist(p);
  return Math.round((list.filter((i) => i.done).length / list.length) * 100);
}
