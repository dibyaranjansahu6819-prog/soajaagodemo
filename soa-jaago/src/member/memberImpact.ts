// SOA JAAGO — member platform data: semester badges, verified contributions, opportunities,
// learning content, community groups. Mock data stands in for the API until it's wired.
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

const iso = (daysAgo: number) => new Date(Date.now() - daysAgo * 86400000).toISOString();

const SEED_CONTRIBUTIONS: Contribution[] = [
  { id: 'c1', type: 'mission', title: 'Bright Minds after-school class — Khandagiri', date: iso(3), hours: 3, status: 'verified', verifiedBy: 'Local admin · QR scan', pillar: 'Education' },
  { id: 'c2', type: 'donation', title: 'Donated 12 storybooks to the village library', date: iso(9), hours: 0, status: 'verified', verifiedBy: 'Donation desk', pillar: 'Education' },
  { id: 'c3', type: 'event', title: 'Blood donation camp — registration desk', date: iso(16), hours: 4, status: 'verified', verifiedBy: 'Event coordinator', pillar: 'Health' },
  { id: 'c4', type: 'skill', title: 'Designed posters for the anti-addiction rally', date: iso(24), hours: 5, status: 'verified', verifiedBy: 'Media team lead', pillar: 'Deliverance from Addiction' },
  { id: 'c5', type: 'mission', title: 'Chandaka plantation drive', date: iso(41), hours: 4, status: 'verified', verifiedBy: 'Local admin · QR scan', pillar: 'Environment' },
  { id: 'c6', type: 'donation', title: 'Winter clothes bundle (8 items)', date: iso(1), hours: 0, status: 'pending', pillar: 'Village Development' },
];

export function contributionsFor(_profile: MemberProfile): Contribution[] {
  return [...SEED_CONTRIBUTIONS].sort((a, b) => b.date.localeCompare(a.date));
}

export function impactStats(profile: MemberProfile) {
  const all = contributionsFor(profile);
  const verified = all.filter((c) => c.status === 'verified');
  return {
    all,
    verified,
    pending: all.filter((c) => c.status === 'pending'),
    hours: verified.reduce((n, c) => n + c.hours, 0),
    /** missions and events attended — QR-verified by the organiser on site */
    missions: verified.filter((c) => c.type === 'mission' || c.type === 'event').length,
    donations: verified.filter((c) => c.type === 'donation').length,
    skills: verified.filter((c) => c.type === 'skill').length,
  };
}

/* ─────────────────────────── My activities (local store) ─────────────────────────── */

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

const ACT_KEY = 'jaago_member_activities';

export function readActivities(): MyActivity[] {
  try {
    return JSON.parse(localStorage.getItem(ACT_KEY) || '[]');
  } catch {
    return [];
  }
}

export function writeActivities(list: MyActivity[]) {
  try {
    localStorage.setItem(ACT_KEY, JSON.stringify(list));
  } catch {
    /* ignore */
  }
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

export const SKILL_REQUESTS: SkillRequest[] = [
  { id: 'sk1', skill: 'Coding', title: 'Attendance export script for local admins', org: 'JAAGO Tech Cell', effort: '6–8 hrs', mode: 'Remote', deadline: '30 Nov' },
  { id: 'sk2', skill: 'Design', title: 'Poster set for the winter clothes drive', org: 'Media team', effort: '3–4 hrs', mode: 'Remote', deadline: '22 Nov' },
  { id: 'sk3', skill: 'Photography', title: 'Document the Sunday health camp', org: 'Health pillar', effort: '4 hrs', mode: 'On-site', deadline: '24 Nov' },
  { id: 'sk4', skill: 'Teaching', title: 'Weekend maths circle for Class 6–8', org: 'Bright Minds', effort: '2 hrs / week', mode: 'On-site', deadline: 'Ongoing' },
  { id: 'sk5', skill: 'Content writing', title: 'Write 3 success stories for the newsletter', org: 'Communications', effort: '3 hrs', mode: 'Remote', deadline: '28 Nov' },
  { id: 'sk6', skill: 'Teaching', title: 'Digital literacy basics for women SHG', org: 'Women Empowerment', effort: '2 hrs / session', mode: 'Hybrid', deadline: '5 Dec' },
];

export interface Campaign {
  id: string;
  title: string;
  cause: string;
  goal: string;
  progress: number;
  ends: string;
  image: string;
}

export const CAMPAIGNS: Campaign[] = [
  { id: 'cp1', title: 'Warm Winter: 1,000 clothes for villages', cause: 'Village Development', goal: '1,000 items', progress: 62, ends: '15 Dec', image: 'https://images.unsplash.com/photo-1488521787991-ed7bbaae773c?w=600&h=360&fit=crop' },
  { id: 'cp2', title: 'Plastic-free Patia — ward clean-up month', cause: 'Environment', goal: '12 clean-ups', progress: 40, ends: '30 Nov', image: 'https://images.unsplash.com/photo-1532996122724-e3c354a0b15b?w=600&h=360&fit=crop' },
  { id: 'cp3', title: 'Read-a-thon: a library in every basti', cause: 'Education', goal: '5 libraries', progress: 80, ends: '10 Jan', image: 'https://images.unsplash.com/photo-1497633762265-9d179a990aa6?w=600&h=360&fit=crop' },
];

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

export const SKILL_BITES: SkillBite[] = [
  { id: 'sb1', title: 'Running a first-aid station', minutes: 3, pillar: 'Health', points: ['Set up in shade, close to water and the entrance.', 'Log every case with time and treatment.', 'Know the nearest PHC and its phone number before the event.'] },
  { id: 'sb2', title: 'Teaching a mixed-age classroom', minutes: 4, pillar: 'Education', points: ['Group children by level, not by age.', 'Give older children a helper role.', 'End with one thing each child can say they learned.'] },
  { id: 'sb3', title: 'Planting a sapling that survives', minutes: 3, pillar: 'Environment', points: ['Dig the pit twice as wide as the root ball.', 'Water deeply once, then twice a week for a month.', 'Assign a local caretaker for every 10 saplings.'] },
  { id: 'sb4', title: 'Talking to someone about addiction', minutes: 4, pillar: 'De-Addiction', points: ['Listen first — avoid blame or labels.', 'Share one concrete, local support option.', 'Follow up after a week; consistency builds trust.'] },
];

export interface LearningPath {
  id: string;
  title: string;
  cause: string;
  color: string;
  lessons: string[];
}

export const LEARNING_PATHS: LearningPath[] = [
  { id: 'lp1', title: 'Community Health Basics', cause: 'Health', color: '#dc2626', lessons: ['Hygiene and handwashing', 'Recognising dehydration', 'Blood donation myths', 'Referral to a PHC'] },
  { id: 'lp2', title: 'Climate Action at Home', cause: 'Environment', color: '#16a34a', lessons: ['Waste segregation', 'Water harvesting', 'Choosing native trees', 'Measuring your footprint'] },
  { id: 'lp3', title: 'Teaching for Impact', cause: 'Education', color: '#2563eb', lessons: ['Lesson planning in 10 minutes', 'Activity-based learning', 'Assessing without exams'] },
];

export interface Challenge {
  id: string;
  title: string;
  days: number;
  cause: string;
  proof: string;
}

export const CHALLENGES: Challenge[] = [
  { id: 'ch1', title: '7-day no single-use plastic', days: 7, cause: 'Environment', proof: 'Share a photo log; a coordinator verifies it.' },
  { id: 'ch2', title: 'Teach one person to read a bus sign', days: 14, cause: 'Education', proof: 'Short note from the learner or a guardian.' },
  { id: 'ch3', title: 'Organise a lane clean-up with neighbours', days: 10, cause: 'Village Development', proof: 'Before/after photos, verified by local admin.' },
];

export interface Commitment {
  id: string;
  title: string;
  when: string;
  where: string;
  spots: number;
}

/** Actionable community commitments — each is a real slot someone is counting on. */
export const COMMITMENTS: Commitment[] = [
  { id: 'cm1', title: 'Saturday lane clean-up crew', when: 'Sat, 7:00–9:00 AM', where: 'Patia, Ward 3', spots: 6 },
  { id: 'cm2', title: 'Weekly reading buddy (1 child)', when: 'Every Sunday, 4 PM', where: 'Khandagiri basti library', spots: 4 },
  { id: 'cm3', title: 'Elderly check-in calls', when: 'Twice a week, flexible', where: 'Remote', spots: 10 },
];

/* ─────────────────────────── Peers (sample) ─────────────────────────── */

export const LEADERBOARD_PEERS = [
  { id: 'p1', name: 'Ananya Patnaik', org: 'SOA ITER, CSE', avatar: 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=120&h=120&fit=crop&crop=face' },
  { id: 'p2', name: 'Rohan Mishra', org: 'Local volunteer', avatar: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=120&h=120&fit=crop&crop=face' },
  { id: 'p3', name: 'Dr. Meena', org: 'SOA Faculty', avatar: 'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?w=120&h=120&fit=crop&crop=face' },
  { id: 'p4', name: 'Eshani Rath', org: 'SOA IMS', avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=120&h=120&fit=crop&crop=face' },
  { id: 'p5', name: 'Arjun Sahu', org: 'Local resident', avatar: 'https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?w=120&h=120&fit=crop&crop=face' },
  // ✎ SAMPLE peers (faces on squad rosters and the game leaderboard) — replace with real members.
  { id: 'p6', name: 'Priya Sahu', org: 'ITER CSE', avatar: 'https://images.unsplash.com/photo-1438761681033-6461ffad8d80?w=120&h=120&fit=crop&crop=face' },
  { id: 'p7', name: 'Aditya Rao', org: 'SOA ITER, ECE', avatar: 'https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?w=120&h=120&fit=crop&crop=face' },
  { id: 'p8', name: 'Neha Behera', org: 'SOA IBCS', avatar: 'https://images.unsplash.com/photo-1544005313-94ddf0286df2?w=120&h=120&fit=crop&crop=face' },
  { id: 'p9', name: 'Subham Das', org: 'Local volunteer', avatar: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=120&h=120&fit=crop&crop=face' },
  { id: 'p10', name: 'Ritika Panda', org: 'SOA SUM Nursing', avatar: 'https://images.unsplash.com/photo-1517841905240-472988babdf9?w=120&h=120&fit=crop&crop=face' },
];
