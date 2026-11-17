// SOA JAAGO — member sign-in state (frontend demo).
//
// PRODUCTION: replace `googleSignIn()` with Supabase Auth Google OAuth
// (supabase.auth.signInWithOAuth({ provider: 'google' })) and store the profile
// in the `profiles` table (RLS: a member can read/write only their own row).
// The bot check (Cloudflare Turnstile / Google reCAPTCHA) MUST be verified
// server-side before the account is created — see README "Security".

export type MemberType = 'student' | 'local' | 'volunteer';

export interface MemberProfile {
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
  /** SOA registration number (10 digits) — required to post in Jaago Voices */
  regNo?: string;
  // Local / volunteer
  area?: string;
  // Optional — completes the profile
  bio?: string;
  interests?: string[];
  emergencyContact?: string;
  /** Skills offered for skill-based volunteering */
  skills?: string[];
  joinedAt: string;
  score: number;
  profileBonusClaimed: boolean;
}

const PROFILE_KEY = 'jaago_member_profile';
const SESSION_KEY = 'jaago_member_session';

const read = <T,>(key: string): T | null => {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : null;
  } catch {
    return null;
  }
};

const write = (key: string, value: unknown) => {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* storage unavailable */
  }
};

export interface GoogleAccount {
  name: string;
  email: string;
  avatar: string;
}

/** Demo stand-in for Google OAuth. Resolves with the Google account. */
export async function googleSignIn(): Promise<GoogleAccount> {
  await new Promise((r) => setTimeout(r, 700));
  return {
    name: 'Rohan Das',
    email: 'rohan.das@gmail.com',
    avatar: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=200&h=200&fit=crop&crop=face',
  };
}

export const getProfile = () => read<MemberProfile>(PROFILE_KEY);
export const isSignedIn = () => Boolean(read<{ email: string }>(SESSION_KEY)) && Boolean(getProfile());

/** After Google sign-in: returning members go straight in; new ones go to onboarding. */
export function startSession(account: GoogleAccount): 'returning' | 'new' {
  write(SESSION_KEY, { email: account.email, at: Date.now() });
  const existing = getProfile();
  if (existing && existing.email === account.email) return 'returning';
  write('jaago_google_account', account);
  return 'new';
}

export const pendingGoogleAccount = () => read<GoogleAccount>('jaago_google_account');

export function saveProfile(p: MemberProfile) {
  write(PROFILE_KEY, p);
}

export function signOut() {
  try {
    localStorage.removeItem(SESSION_KEY);
  } catch {
    /* ignore */
  }
}

export function makeJaagoId() {
  const n = Math.floor(1000 + Math.random() * 9000);
  return `JG-${new Date().getFullYear()}-${n}`;
}

/** Fields that count toward profile completion. */
export function completionChecklist(p: MemberProfile) {
  const isStudent = p.memberType === 'student';
  return [
    { key: 'name', label: 'Name', done: Boolean(p.name) },
    { key: 'age', label: 'Age', done: p.age > 0 },
    { key: 'profession', label: 'Profession', done: Boolean(p.profession) },
    { key: 'mobile', label: 'Mobile number', done: /^\d{10}$/.test(p.mobile) },
    isStudent
      ? { key: 'college', label: 'College, branch & semester', done: Boolean(p.college && p.branch && (p.semester || p.year)) }
      : { key: 'area', label: 'Your area / locality', done: Boolean(p.area) },
    ...(isStudent ? [{ key: 'regNo', label: 'SOA registration number (for Jaago Voices)', done: /^\d{10}$/.test(p.regNo ?? '') }] : []),
    { key: 'interests', label: 'Pick causes you care about', done: (p.interests?.length ?? 0) > 0 },
    { key: 'bio', label: 'One-line bio', done: Boolean(p.bio) },
    { key: 'emergency', label: 'Emergency contact', done: Boolean(p.emergencyContact) },
  ];
}

export function completionPercent(p: MemberProfile) {
  const list = completionChecklist(p);
  return Math.round((list.filter((i) => i.done).length / list.length) * 100);
}

/** QR payload a local admin scans for attendance (verified server-side in production). */
export const attendancePayload = (p: MemberProfile) => `JAAGO|${p.jaagoId}|${p.id}`;
