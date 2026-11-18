// SOA JAAGO — who may post and reply in Jaago Voices, daily limits, reports and the vouch chain.
//
// FRONTEND DEMO: everything below lives in localStorage so the flow can be tried end to end.
// PRODUCTION: every rule here MUST be enforced again on the server (Supabase RLS + an edge
// function). The browser copy only shapes the UI; it is never the source of truth. See README
// "Community (Jaago Voices)" for the tables, checks and the admin report queue.
import type { MemberProfile } from './memberAuth';
import { todayKey } from './memberGames';

/* ─────────────────────────── Daily limits ─────────────────────────── */

export const VOICE_LIMITS = {
  member: { posts: 3, replies: 20 },
  admin: { posts: 10, replies: 100 },
} as const;

const USAGE_KEY = 'jaago_voices_usage';
const REPORTS_KEY = 'jaago_voices_reports';
const DISCLAIMER_KEY = 'jaago_voices_disclaimer';
const TRUST_KEY = 'jaago_voices_trust';
const VOUCHES_KEY = 'jaago_voices_vouches_given';

const read = <T,>(key: string, fallback: T): T => {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
};
const write = (key: string, value: unknown) => {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* storage unavailable */
  }
};

export interface VoiceUsage {
  date: string;
  posts: number;
  replies: number;
}

/** Posts and replies used today (resets at local midnight). */
export function readUsage(): VoiceUsage {
  const u = read<VoiceUsage | null>(USAGE_KEY, null);
  return u && u.date === todayKey() ? u : { date: todayKey(), posts: 0, replies: 0 };
}

export function addUsage(kind: 'posts' | 'replies'): VoiceUsage {
  const u = readUsage();
  const next = { ...u, [kind]: u[kind] + 1 };
  write(USAGE_KEY, next);
  return next;
}

/* ─────────────────────────── Reports ─────────────────────────── */

export interface VoiceReport {
  /** `post:<id>` or `reply:<id>` */
  key: string;
  type: 'post' | 'reply';
  targetId: string;
  excerpt: string;
  author: string;
  /** how many members reported it (one report per member) */
  count: number;
  reasons: string[];
  lastAt: string;
}

export const REPORT_REASONS = ['Harmful or hateful', 'Harassment or bullying', 'Misinformation', 'Spam or self-promotion', 'Personal details shared'] as const;

export const readReports = () => read<VoiceReport[]>(REPORTS_KEY, []);

export const hasReported = (type: 'post' | 'reply', targetId: string) => readReports().some((r) => r.key === `${type}:${targetId}`);

/** One report per member per item. Returns false if this member already reported it. */
export function addReport(input: { type: 'post' | 'reply'; targetId: string; excerpt: string; author: string; reason: string }): boolean {
  const key = `${input.type}:${input.targetId}`;
  const list = readReports();
  if (list.some((r) => r.key === key)) return false;
  list.push({ key, type: input.type, targetId: input.targetId, excerpt: input.excerpt.slice(0, 180), author: input.author, count: 1, reasons: [input.reason], lastAt: new Date().toISOString() });
  write(REPORTS_KEY, list);
  return true;
}

/** Admin queue order: most-reported first, then the most recent. */
export const sortReportQueue = <T extends { count: number; lastAt: string }>(list: T[]) =>
  [...list].sort((a, b) => b.count - a.count || b.lastAt.localeCompare(a.lastAt));

/* ─────────────────────────── Disclaimer ─────────────────────────── */

export interface DisclaimerAcceptance {
  at: string;
  rules: boolean;
  privacy: boolean;
  tracking: boolean;
}
export const readDisclaimer = () => read<DisclaimerAcceptance | null>(DISCLAIMER_KEY, null);
export const acceptDisclaimer = () => write(DISCLAIMER_KEY, { at: new Date().toISOString(), rules: true, privacy: true, tracking: true });

/* ─────────────────────────── Trust & the vouch chain ─────────────────────────── */

/**
 * The first trusted members, set up by the main admin at launch (by JAAGO ID).
 * After that, only a trusted member can vouch for a new one — every vouch is recorded,
 * so for any member we know who let them in.
 * ✎ SAMPLE IDs — the main admin replaces these with the real founding bearers.
 */
export const TRUSTED_SEED: { jaagoId: string; name: string; role: 'admin' | 'bearer' }[] = [
  { jaagoId: 'JG-2026-0001', name: 'Main admin (JAAGO core)', role: 'admin' },
  { jaagoId: 'JG-2026-0002', name: 'President, SOA JAAGO', role: 'bearer' },
  { jaagoId: 'JG-2026-0003', name: 'Secretary, SOA JAAGO', role: 'bearer' },
];

export interface TrustRecord {
  /** who vouched — always a trusted member (or the main admin) */
  vouchedBy: string;
  voucherName: string;
  at: string;
}
export const readTrust = () => read<TrustRecord | null>(TRUST_KEY, null);
export const saveTrust = (t: TrustRecord) => write(TRUST_KEY, t);

export interface VouchGiven {
  jaagoId: string;
  regNo: string;
  note: string;
  at: string;
}
export const readVouchesGiven = () => read<VouchGiven[]>(VOUCHES_KEY, []);
export function addVouch(v: Omit<VouchGiven, 'at'>) {
  const list = readVouchesGiven();
  list.unshift({ ...v, at: new Date().toISOString() });
  write(VOUCHES_KEY, list);
}

/* ─────────────────────────── Access check ─────────────────────────── */

/** Offline JAAGO activities needed before posting (two of the same kind count). */
export const MIN_OFFLINE_ACTIVITIES = 2;

/** SOA registration numbers are 10 digits, e.g. 2241016123. */
export const REG_NO_PATTERN = /^\d{10}$/;

export const isSoaCollege = (college?: string) =>
  Boolean(college && /\b(SOA|ITER|IMS|SUM|IBCS|SNS|IDS|SPS|Siksha|Anusandhan)\b/i.test(college));

export type AccessLevel = 'visitor' | 'not-soa' | 'needs-profile' | 'needs-disclaimer' | 'pending' | 'trusted';

export interface CommunityAccess {
  level: AccessLevel;
  isAdmin: boolean;
  /** profile items still missing for the community */
  missing: string[];
  activities: number;
  trust: TrustRecord | null;
  canPost: boolean;
  canReply: boolean;
  /** reading and reporting are open to every signed-in member */
  canReport: boolean;
  limits: { posts: number; replies: number };
}

/** Profile items the community needs: SOA registration number, phone number and a profile photo. */
export function missingFor(profile: MemberProfile): string[] {
  const missing: string[] = [];
  if (!REG_NO_PATTERN.test(profile.regNo ?? '')) missing.push('SOA registration number');
  if (!/^\d{10}$/.test(profile.mobile ?? '')) missing.push('Phone number');
  if (!profile.avatar) missing.push('Profile photo');
  return missing;
}

/**
 * @param offlineActivities verified on-ground activities (organiser scanned the member's QR)
 */
export function communityAccess(profile: MemberProfile | null, offlineActivities: number, signedIn: boolean): CommunityAccess {
  const seed = profile ? TRUSTED_SEED.find((t) => t.jaagoId === profile.jaagoId) : undefined;
  const isAdmin = seed?.role === 'admin';
  const limits = isAdmin ? VOICE_LIMITS.admin : VOICE_LIMITS.member;
  const base = { isAdmin, activities: offlineActivities, limits, canPost: false, canReply: false, canReport: false, missing: [] as string[], trust: null };
  if (!profile || !signedIn) return { ...base, level: 'visitor' };
  if (profile.memberType !== 'student' || !isSoaCollege(profile.college)) return { ...base, canReport: true, level: 'not-soa' };

  // The disclaimer comes first: it's shown the moment a member opens Voices.
  if (!readDisclaimer()) return { ...base, canReport: true, missing: missingFor(profile), level: 'needs-disclaimer' };
  const missing = missingFor(profile);
  if (missing.length) return { ...base, canReport: true, missing, level: 'needs-profile' };

  const trust: TrustRecord | null = seed ? { vouchedBy: 'main-admin', voucherName: 'Main admin (initial trusted list)', at: profile.joinedAt } : readTrust();
  const trusted = Boolean(trust) && (Boolean(seed) || offlineActivities >= MIN_OFFLINE_ACTIVITIES);
  return { ...base, canReport: true, trust, canPost: trusted, canReply: trusted, level: trusted ? 'trusted' : 'pending' };
}
