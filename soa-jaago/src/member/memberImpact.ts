// SOA JAAGO — member platform data: semester badges, verified contributions, opportunities,
// learning content shapes. The data itself comes from the API (see memberHub.ts, learningContent.ts).
import { Award, Medal, Crown, Sprout, Leaf, TreePine, Compass, Flame } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { MemberProfile } from './memberAuth';

/* ─────────────────────────── Semester badges ─────────────────────────── */

export interface Tier {
  name: string;
  /** the semester (1–8) this badge belongs to */
  min: number;
  reward: string;
  color: string;
  icon: LucideIcon;
}

/**
 * One badge per semester — a new one every 6 months, 8 across a 4-year degree. A student starts
 * on the badge of the semester they enter at sign-up, then moves up one badge every 6 months.
 * Badges mark time spent with JAAGO, not points: there is no JAAGO score.
 */
export const TIERS: Tier[] = [
  { name: 'Seedling', min: 1, reward: 'Welcome kit and your QR membership card', color: '#6b8f4e', icon: Sprout },
  { name: 'Sprout', min: 2, reward: 'Digital badge for your profile', color: '#4f7d4a', icon: Leaf },
  { name: 'Sapling', min: 3, reward: 'Semester certificate', color: '#a8741a', icon: TreePine },
  { name: 'Pathfinder', min: 4, reward: 'Pathfinder certificate and pin', color: '#c2622d', icon: Compass },
  { name: 'Torchbearer', min: 5, reward: 'Torchbearer certificate', color: '#d9480f', icon: Flame },
  { name: 'Changemaker', min: 6, reward: 'Silver medal and appreciation certificate', color: '#b83c4a', icon: Award },
  { name: 'Mentor', min: 7, reward: 'Gold medal and JAAGO merchandise', color: '#8a3b5c', icon: Medal },
  { name: 'JAAGO Legend', min: 8, reward: 'Final-year recognition at the annual meet', color: '#b8860b', icon: Crown },
];

export const BADGE_MONTHS = 6;

/** The semester a member entered with: the semester they picked, else from their year, else 1. */
export function entrySemester(profile: Pick<MemberProfile, 'semester' | 'year'>): number {
  if (profile.semester && profile.semester >= 1) return Math.min(8, Math.round(profile.semester));
  const y = Number.parseInt(profile.year ?? '', 10);
  return Number.isFinite(y) && y > 0 ? Math.min(8, y * 2 - 1) : 1;
}

/**
 * The member's current semester badge. Starts at the entered semester and moves up one badge
 * every 6 months after joining, capped at 8.
 */
export function badgeFor(profile: Pick<MemberProfile, 'semester' | 'year' | 'joinedAt'>, now = Date.now()) {
  const months = Math.max(0, (now - new Date(profile.joinedAt).getTime()) / (30.44 * 864e5));
  const steps = Math.floor(months / BADGE_MONTHS);
  const semester = Math.min(8, entrySemester(profile) + steps);
  const idx = semester - 1;
  const current = TIERS[idx];
  const next = TIERS[idx + 1];
  const into = months - steps * BADGE_MONTHS;
  const pct = next ? Math.min(100, Math.round((into / BADGE_MONTHS) * 100)) : 100;
  return { current, next, index: idx, semester, pct, monthsToNext: next ? Math.max(1, Math.ceil(BADGE_MONTHS - into)) : 0 };
}

/**
 * Events a member is expected to have attended by a semester: 2.5 per semester (about 5 a year).
 * A student who joins in semester 3 is measured against 7.5 events, so 3 events = 40%.
 */
export const EVENTS_PER_SEMESTER = 2.5;

export function eventGoal(semester: number, attended: number) {
  const target = EVENTS_PER_SEMESTER * Math.max(1, semester);
  return {
    /** shown as a whole number of events */
    goal: Math.ceil(target),
    pct: Math.min(100, Math.round((attended / target) * 100)),
    left: Math.max(0, Math.ceil(target) - attended),
  };
}

/* ─────────────────────────── Verified contributions ─────────────────────────── */

export type ContributionType = 'mission' | 'event' | 'donation' | 'skill' | 'campaign';
export type ContributionStatus = 'verified' | 'pending';

export interface Contribution {
  id: string;
  type: ContributionType;
  title: string;
  date: string; // ISO
  hours: number;
  status: ContributionStatus;
  verifiedBy?: string;
  /** Which of JAAGO's eight pillars this work served. */
  pillar?: Pillar;
}

/** JAAGO's eight pillars (ARCHITECTURE: "8 Pillars of JAAGO"). */
export const PILLARS = [
  'Self-Refinement',
  'Village Development',
  'Education',
  'Environment',
  'Health',
  'Deliverance from Addiction',
  'Eradication of Evil Customs',
  'Women Empowerment',
] as const;
export type Pillar = (typeof PILLARS)[number];

/** Short labels for tight spaces (radar axes, chips). */
export const PILLAR_SHORT: Record<Pillar, string> = {
  'Self-Refinement': 'Self-Refinement',
  'Village Development': 'Village Dev.',
  Education: 'Education',
  Environment: 'Environment',
  Health: 'Health',
  'Deliverance from Addiction': 'De-Addiction',
  'Eradication of Evil Customs': 'Evil Customs',
  'Women Empowerment': 'Women Empower.',
};

/** Verified activities per pillar (0 where you have not contributed yet). */
export function pillarCounts(verified: Contribution[]): Record<Pillar, number> {
  const out = Object.fromEntries(PILLARS.map((p) => [p, 0])) as Record<Pillar, number>;
  verified.forEach((c) => {
    out[c.pillar ?? 'Self-Refinement'] += 1;
  });
  return out;
}




/* ─────────────────────────── My activities (from me/commitments/) ─────────────────────────── */

export type ActivityKind = 'mission' | 'event' | 'donation' | 'skill' | 'campaign' | 'commitment' | 'challenge' | 'team';
export type ActivityStatus = 'upcoming' | 'pending' | 'completed';

export interface MyActivity {
  id: string;
  refId: string;
  kind: ActivityKind;
  title: string;
  when: string;
  detail?: string;
  status: ActivityStatus;
}



/* ─────────────────────────── Opportunities ─────────────────────────── */

export const DONATION_CATEGORIES = [
  { key: 'books', label: 'Books', hint: 'Textbooks, storybooks, guides' },
  { key: 'clothes', label: 'Clothes', hint: 'Clean, wearable, seasonal' },
  { key: 'stationery', label: 'Stationery', hint: 'Notebooks, pens, geometry sets' },
  { key: 'toys', label: 'Toys', hint: 'Safe, complete, non-electronic' },
  { key: 'plants', label: 'Plants', hint: 'Saplings and seeds for drives' },
  { key: 'other', label: 'Other useful items', hint: 'Bags, blankets, utensils' },
] as const;

export type DonationKey = (typeof DONATION_CATEGORIES)[number]['key'];

export const DROP_POINTS = ['SOA ITER campus — JAAGO desk', 'Khandagiri community centre', 'Request a pick-up (Bhubaneswar)'];

export interface SkillRequest {
  id: string;
  skill: 'Coding' | 'Design' | 'Photography' | 'Teaching' | 'Content writing';
  title: string;
  org: string;
  effort: string;
  mode: 'Remote' | 'On-site' | 'Hybrid';
  deadline: string;
}

export const SKILLS = ['Coding', 'Design', 'Photography', 'Teaching', 'Content writing'] as const;


export interface Campaign {
  id: string;
  title: string;
  cause: string;
  goal: string;
  progress: number;
  ends: string;
  image: string;
}


/* ─────────────────────────── Learn & Act ─────────────────────────── */

export const CAUSE_SPOTLIGHT = {
  cause: 'Menstrual hygiene in rural Odisha',
  pillar: 'Women Empowerment',
  fact: 'Many adolescent girls in rural India miss school days each month because of a lack of access to sanitary products and private, clean toilets.',
  whatWeDo: 'JAAGO volunteers run awareness sessions with ASHA workers and distribute reusable pads through self-help groups.',
  action: 'Join the next awareness session or donate unopened sanitary products at the JAAGO desk.',
  image: 'https://images.unsplash.com/photo-1509099836639-18ba1795216d?w=900&h=500&fit=crop',
};

export interface SkillBite {
  id: string;
  title: string;
  minutes: number;
  pillar: string;
  points: string[];
}


export interface LearningPath {
  id: string;
  title: string;
  cause: string;
  color: string;
  lessons: string[];
}


export interface Challenge {
  id: string;
  title: string;
  days: number;
  cause: string;
  proof: string;
}


export interface Commitment {
  id: string;
  title: string;
  when: string;
  where: string;
  spots: number;
}


