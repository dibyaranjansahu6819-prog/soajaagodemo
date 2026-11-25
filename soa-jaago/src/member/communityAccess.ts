// SOA JAAGO — who may post and reply in Jaago Voices (rules enforced by the backend).
//
// The server works the access level out (apps/community/access.py: visitor → not-soa → needs-disclaimer →
// needs-profile → pending → revoked / muted → trusted) together with daily limits and the checklist. This
// file holds the shared types and constants; `GET community/access/` supplies the live values (see
// member/voices.ts and useCommunityAccess in this file's consumers). The browser never decides anything.

export const VOICE_LIMITS = {
  member: { posts: 3, replies: 20 },
  admin: { posts: 10, replies: 100 },
} as const;

/**
 * The first trusted members used by the admin portal's Trust screen (src/admin/TrustManager.tsx), which still shows
 * sample records. The member site does not use it: trust comes from the server (community/access/).
 */
export const TRUSTED_SEED: { jaagoId: string; name: string; role: 'admin' | 'bearer' }[] = [
  { jaagoId: 'JG-2026-0001', name: 'Main admin (JAAGO core)', role: 'admin' },
  { jaagoId: 'JG-2026-0002', name: 'President, SOA JAAGO', role: 'bearer' },
  { jaagoId: 'JG-2026-0003', name: 'Secretary, SOA JAAGO', role: 'bearer' },
];

export const REPORT_REASONS = ['Harmful or hateful', 'Harassment or bullying', 'Misinformation', 'Spam or self-promotion', 'Personal details shared'] as const;

/** Offline JAAGO activities needed before posting (two of the same kind count). */
export const MIN_OFFLINE_ACTIVITIES = 2;

/** SOA registration numbers are letters and digits (e.g. 2241016123 or 22BCE0042). The server stores them in upper case. */
export const REG_NO_PATTERN = /^[A-Za-z0-9]+$/;

export type AccessLevel = 'visitor' | 'not-soa' | 'needs-disclaimer' | 'needs-profile' | 'pending' | 'revoked' | 'muted' | 'trusted';

export interface AccessSteps {
  disclaimer: boolean;
  profile: { done: boolean; missing: string[] };
  activities: { done: number; needed: number; ok: boolean };
  vouch: boolean;
}

export interface CommunityAccess {
  level: AccessLevel;
  isAdmin: boolean;
  /** profile items still missing for the community */
  missing: string[];
  canPost: boolean;
  canReply: boolean;
  /** reading and reporting are open to every signed-in member */
  canReport: boolean;
  limits: { posts: number; replies: number };
  usage: { posts: number; replies: number };
  postsLeft: number;
  repliesLeft: number;
  steps: AccessSteps | null;
  trust: { status: string; vouchedBy: { name: string; mainAdmin: boolean } | null } | null;
  /** what to tell the member when posting is closed to them */
  reason: string;
}

/** Access for someone who is not signed in. */
export const VISITOR_ACCESS: CommunityAccess = {
  level: 'visitor',
  isAdmin: false,
  missing: [],
  canPost: false,
  canReply: false,
  canReport: false,
  limits: VOICE_LIMITS.member,
  usage: { posts: 0, replies: 0 },
  postsLeft: 0,
  repliesLeft: 0,
  steps: null,
  trust: null,
  reason: 'Sign in to take part.',
};
