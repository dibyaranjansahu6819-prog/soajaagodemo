// SOA JAAGO — member platform data: tiers, verified contributions, opportunities,
// learning content, community groups. Mock data stands in for the API until it's wired.
import { Award, Medal, Trophy, Crown, Sprout } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { MemberProfile } from './memberAuth';

/* ─────────────────────────── Tiers (lifetime) ─────────────────────────── */

export interface Tier {
  name: string;
  min: number;
  reward: string;
  color: string;
  icon: LucideIcon;
}

/** Lifetime achievement tiers. Separate from monthly leaderboard rank. */
export const TIERS: Tier[] = [
  { name: 'Newcomer', min: 0, reward: 'Welcome kit and your QR membership card', color: '#64748b', icon: Sprout },
  { name: 'Active Contributor', min: 100, reward: 'Digital badge and certificate', color: '#2563eb', icon: Award },
  { name: 'Community Builder', min: 300, reward: 'Silver medal and appreciation certificate', color: '#64748b', icon: Medal },
  { name: 'Changemaker', min: 700, reward: 'Gold medal and JAAGO merchandise eligibility', color: '#d97706', icon: Trophy },
  { name: 'JAAGO Champion', min: 1500, reward: 'Special recognition and exclusive rewards', color: '#7c3aed', icon: Crown },
];

export function tierFor(score: number) {
  let idx = 0;
  TIERS.forEach((t, i) => {
    if (score >= t.min) idx = i;
  });
  const current = TIERS[idx];
  const next = TIERS[idx + 1];
  const pct = next ? Math.min(100, Math.round(((score - current.min) / (next.min - current.min)) * 100)) : 100;
  return { current, next, index: idx, pct, toNext: next ? next.min - score : 0 };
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
  points: number;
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

/** Verified points per pillar (0 where you have not contributed yet). */
export function pillarPoints(verified: Contribution[]): Record<Pillar, number> {
  const out = Object.fromEntries(PILLARS.map((p) => [p, 0])) as Record<Pillar, number>;
  verified.forEach((c) => {
    out[c.pillar ?? 'Self-Refinement'] += c.points;
  });
  return out;
}

/** Points are awarded only once a local admin / coordinator verifies the contribution. */
export const POINT_RULES: { type: ContributionType; label: string; rule: string }[] = [
  { type: 'mission', label: 'On-ground mission', rule: '10 pts per verified hour (QR attendance)' },
  { type: 'event', label: 'Event volunteering', rule: '10 pts per verified hour' },
  { type: 'donation', label: 'Item donation', rule: '20–60 pts once items are received and checked' },
  { type: 'skill', label: 'Skill contribution', rule: '30–120 pts once the coordinator approves the work' },
  { type: 'campaign', label: 'Campaign', rule: 'Points per verified task completed' },
];

const iso = (daysAgo: number) => new Date(Date.now() - daysAgo * 86400000).toISOString();

const SEED_CONTRIBUTIONS: Contribution[] = [
  { id: 'c1', type: 'mission', title: 'Bright Minds after-school class — Khandagiri', date: iso(3), hours: 3, points: 30, status: 'verified', verifiedBy: 'Local admin · QR scan', pillar: 'Education' },
  { id: 'c2', type: 'donation', title: 'Donated 12 storybooks to the village library', date: iso(9), hours: 0, points: 40, status: 'verified', verifiedBy: 'Donation desk', pillar: 'Education' },
  { id: 'c3', type: 'event', title: 'Blood donation camp — registration desk', date: iso(16), hours: 4, points: 40, status: 'verified', verifiedBy: 'Event coordinator', pillar: 'Health' },
  { id: 'c4', type: 'skill', title: 'Designed posters for the anti-addiction rally', date: iso(24), hours: 5, points: 60, status: 'verified', verifiedBy: 'Media team lead', pillar: 'Deliverance from Addiction' },
  { id: 'c5', type: 'mission', title: 'Chandaka plantation drive', date: iso(41), hours: 4, points: 40, status: 'verified', verifiedBy: 'Local admin · QR scan', pillar: 'Environment' },
  { id: 'c6', type: 'donation', title: 'Winter clothes bundle (8 items)', date: iso(1), hours: 0, points: 30, status: 'pending', pillar: 'Village Development' },
];

export function contributionsFor(profile: MemberProfile): Contribution[] {
  const list = [...SEED_CONTRIBUTIONS];
  if (profile.score > 0) {
    list.push({
      id: 'carry',
      type: 'campaign',
      title: 'Earlier JAAGO activity (carried over)',
      date: profile.joinedAt,
      hours: 0,
      points: profile.score,
      status: 'verified',
      verifiedBy: 'JAAGO records',
      pillar: 'Self-Refinement',
    });
  }
  return list.sort((a, b) => b.date.localeCompare(a.date));
}

export function impactStats(profile: MemberProfile) {
  const all = contributionsFor(profile);
  const verified = all.filter((c) => c.status === 'verified');
  const monthStart = new Date();
  monthStart.setDate(1);
  monthStart.setHours(0, 0, 0, 0);
  return {
    all,
    verified,
    pending: all.filter((c) => c.status === 'pending'),
    lifetime: verified.reduce((n, c) => n + c.points, 0),
    monthly: verified.filter((c) => new Date(c.date) >= monthStart).reduce((n, c) => n + c.points, 0),
    hours: verified.reduce((n, c) => n + c.hours, 0),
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

/* ─────────────────────────── Leaderboards ─────────────────────────── */

export const LEADERBOARD_PEERS = [
  { id: 'p1', name: 'Ananya Patnaik', org: 'SOA ITER, CSE', avatar: 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=120&h=120&fit=crop&crop=face', lifetime: 1640, monthly: 180 },
  { id: 'p2', name: 'Rohan Mishra', org: 'Local volunteer', avatar: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=120&h=120&fit=crop&crop=face', lifetime: 940, monthly: 210 },
  { id: 'p3', name: 'Dr. Meena', org: 'SOA Faculty', avatar: 'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?w=120&h=120&fit=crop&crop=face', lifetime: 820, monthly: 60 },
  { id: 'p4', name: 'Eshani Rath', org: 'SOA IMS', avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=120&h=120&fit=crop&crop=face', lifetime: 430, monthly: 120 },
  { id: 'p5', name: 'Arjun Sahu', org: 'Local resident', avatar: 'https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?w=120&h=120&fit=crop&crop=face', lifetime: 260, monthly: 90 },
  // ✎ SAMPLE peers so the board shows a realistic "your rank" — replace with real totals from the database.
  { id: 'p6', name: 'Priya Sahu', org: 'ITER CSE', avatar: 'https://images.unsplash.com/photo-1438761681033-6461ffad8d80?w=120&h=120&fit=crop&crop=face', lifetime: 720, monthly: 150 },
  { id: 'p7', name: 'Aditya Rao', org: 'SOA ITER, ECE', avatar: 'https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?w=120&h=120&fit=crop&crop=face', lifetime: 610, monthly: 170 },
  { id: 'p8', name: 'Neha Behera', org: 'SOA IBCS', avatar: 'https://images.unsplash.com/photo-1544005313-94ddf0286df2?w=120&h=120&fit=crop&crop=face', lifetime: 380, monthly: 140 },
  { id: 'p9', name: 'Subham Das', org: 'Local volunteer', avatar: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=120&h=120&fit=crop&crop=face', lifetime: 300, monthly: 110 },
  { id: 'p10', name: 'Ritika Panda', org: 'SOA SUM Nursing', avatar: 'https://images.unsplash.com/photo-1517841905240-472988babdf9?w=120&h=120&fit=crop&crop=face', lifetime: 180, monthly: 70 },
];
