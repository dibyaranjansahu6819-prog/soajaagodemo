// SOA JAAGO — Jaago Voices (Community) mock data
// Shared by the landing-page Community Spotlight and the /community page.
// When Supabase is wired up, replace these arrays with queries on
// `voices_posts`, `voices_spaces`, `voices_polls` and `official_updates`.

export type DiscussionKind = 'Idea Pitch' | 'Discussion' | 'Question' | 'Story';

export type ThemeKey =
  | 'Environment'
  | 'Education'
  | 'Health'
  | 'Village Dev'
  | 'Women Empowerment'
  | 'De-Addiction'
  | 'Self-Refinement'
  | 'Evil Customs';

export interface Discussion {
  id: string;
  kind: DiscussionKind;
  theme: ThemeKey;
  title: string;
  excerpt: string;
  author: string;
  avatar: string;
  org: string;
  badge: string;
  upvotes: number;
  replies: number;
  views: number;
  shares: number;
  /** Hours since posted — used for "Latest" sort and time labels. */
  hoursAgo: number;
  resolved?: boolean;
}

export interface Space {
  id: string;
  title: string;
  host: string;
  speakers: string[];
  listeners: number;
  status: 'LIVE' | 'SCHEDULED' | 'ENDED';
  when: string;
  theme: ThemeKey;
}

export interface PollOption {
  id: string;
  label: string;
  emoji: string;
  votes: number;
  tone: 'green' | 'pink' | 'blue' | 'yellow';
}

export interface Poll {
  id: string;
  question: string;
  setBy: string;
  status: 'LIVE' | 'ENDED';
  endsIn: string;
  options: PollOption[];
}

export interface OfficialUpdate {
  id: string;
  title: string;
  body: string;
  date: string;
}

export interface Person {
  id: string;
  name: string;
  avatar: string;
  org: string;
  badge: string;
  score: number;
}

export const THEME_COLORS: Record<ThemeKey, { bg: string; ink: string; emoji: string }> = {
  Environment: { bg: '#bbf7d0', ink: '#14532d', emoji: '🌱' },
  Education: { bg: '#bfdbfe', ink: '#1e3a8a', emoji: '📘' },
  Health: { bg: '#fecaca', ink: '#7f1d1d', emoji: '➕' },
  'Village Dev': { bg: '#ddd6fe', ink: '#4c1d95', emoji: '🏡' },
  'Women Empowerment': { bg: '#fbcfe8', ink: '#831843', emoji: '💪' },
  'De-Addiction': { bg: '#fed7aa', ink: '#7c2d12', emoji: '🚭' },
  'Self-Refinement': { bg: '#fef08a', ink: '#713f12', emoji: '🧘' },
  'Evil Customs': { bg: '#e2e8f0', ink: '#0f172a', emoji: '⚖️' },
};

export const KIND_STYLES: Record<DiscussionKind, { bg: string; emoji: string }> = {
  'Idea Pitch': { bg: '#fde047', emoji: '💡' },
  Discussion: { bg: '#e9d5ff', emoji: '💬' },
  Question: { bg: '#a5f3fc', emoji: '❓' },
  Story: { bg: '#fdba74', emoji: '📖' },
};

const AV = {
  ananya: 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=120&h=120&fit=crop&crop=face',
  rohan: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=120&h=120&fit=crop&crop=face',
  meena: 'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?w=120&h=120&fit=crop&crop=face',
  aditya: 'https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?w=120&h=120&fit=crop&crop=face',
  eshani: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=120&h=120&fit=crop&crop=face',
  priya: 'https://images.unsplash.com/photo-1438761681033-6461ffad8d80?w=120&h=120&fit=crop&crop=face',
  arjun: 'https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?w=120&h=120&fit=crop&crop=face',
  neha: 'https://images.unsplash.com/photo-1544005313-94ddf0286df2?w=120&h=120&fit=crop&crop=face',
};

export const DISCUSSIONS: Discussion[] = [
  {
    id: 'd1',
    kind: 'Idea Pitch',
    theme: 'Education',
    title: 'Free Coding Bootcamp for Slum Kids in Bhubaneswar',
    excerpt:
      'Weekend Scratch + Python sessions for 30 kids at Khandagiri. We have 6 laptops and 4 mentors — need 2 more mentors and a room.',
    author: 'Ananya',
    avatar: AV.ananya,
    org: 'SOA ITER',
    badge: '🎯 Contributor',
    upvotes: 124,
    replies: 32,
    views: 1240,
    shares: 14,
    hoursAgo: 20,
  },
  {
    id: 'd2',
    kind: 'Discussion',
    theme: 'Health',
    title: 'Health camp logistics for nearby villages',
    excerpt:
      'Medicines were short by noon at Tankapani. Proposing a pre-registration form + token system so we can stock by headcount.',
    author: 'Dr. Meena',
    avatar: AV.meena,
    org: 'SOA Faculty',
    badge: '🏛 Faculty',
    upvotes: 67,
    replies: 18,
    views: 640,
    shares: 9,
    hoursAgo: 52,
    resolved: true,
  },
  {
    id: 'd3',
    kind: 'Idea Pitch',
    theme: 'Environment',
    title: 'Adopt-a-Sapling: every planted tree gets a student guardian',
    excerpt:
      '3,200 trees planted, but who waters them in May? Each guardian logs a photo monthly and earns +5 per verified check-in.',
    author: 'Rohan Mishra',
    avatar: AV.rohan,
    org: 'Local Volunteer',
    badge: '🔥 Active',
    upvotes: 98,
    replies: 27,
    views: 910,
    shares: 22,
    hoursAgo: 8,
  },
  {
    id: 'd4',
    kind: 'Question',
    theme: 'Village Dev',
    title: 'How do we get panchayat permission for a solar street-light drive?',
    excerpt:
      'Jatni village wants 12 solar lights along the school road. Has anyone navigated the panchayat approval process before?',
    author: 'Aditya Rao',
    avatar: AV.aditya,
    org: 'SOA ITER, ECE',
    badge: '🎯 Contributor',
    upvotes: 41,
    replies: 36,
    views: 1320,
    shares: 5,
    hoursAgo: 30,
  },
  {
    id: 'd5',
    kind: 'Idea Pitch',
    theme: 'Women Empowerment',
    title: 'Menstrual-hygiene kits + talk sessions in 5 Khordha schools',
    excerpt:
      'Partnering with a local SHG to stitch reusable pads. Need volunteers who can speak Odia for the awareness sessions.',
    author: 'Eshani Nanda',
    avatar: AV.eshani,
    org: 'KIIT University',
    badge: '🌟 Awakened',
    upvotes: 112,
    replies: 21,
    views: 780,
    shares: 31,
    hoursAgo: 4,
  },
  {
    id: 'd6',
    kind: 'Story',
    theme: 'De-Addiction',
    title: 'Our street play at Master Canteen made 3 dads stop smoking',
    excerpt:
      'Followed up two weeks later — three of the fathers who watched have quit. Sharing the script so other teams can reuse it.',
    author: 'Priya Sahu',
    avatar: AV.priya,
    org: 'ITER CSE',
    badge: '🔥 Active',
    upvotes: 156,
    replies: 44,
    views: 2010,
    shares: 48,
    hoursAgo: 70,
  },
  {
    id: 'd7',
    kind: 'Discussion',
    theme: 'Self-Refinement',
    title: '30-day no-phone-before-9AM challenge — who is in?',
    excerpt:
      'Proposing a JAAGO-wide habit streak. Daily check-in on the app, +2 points per day, leaderboard resets every month.',
    author: 'Arjun Das',
    avatar: AV.arjun,
    org: 'SOM',
    badge: '🌱 Seedling',
    upvotes: 58,
    replies: 63,
    views: 1105,
    shares: 12,
    hoursAgo: 14,
  },
  {
    id: 'd8',
    kind: 'Question',
    theme: 'Evil Customs',
    title: 'Approaching dowry conversations respectfully in villages',
    excerpt:
      'Elders often shut down outsiders. What framing has worked for you — legal awareness, stories, or women-led circles?',
    author: 'Neha Verma',
    avatar: AV.neha,
    org: 'SOA Env Club',
    badge: '🎯 Contributor',
    upvotes: 73,
    replies: 29,
    views: 860,
    shares: 17,
    hoursAgo: 96,
  },
];

/** Trending score = upvotes weighted by recency (last 7 days only). */
export function trendingScore(d: Discussion) {
  return d.upvotes / Math.pow(d.hoursAgo + 2, 0.6);
}

/** Top-N discussions from the last 7 days ranked by upvotes (spec: Community Spotlight). */
export function spotlightDiscussions(n = 3) {
  return [...DISCUSSIONS]
    .filter((d) => d.hoursAgo <= 24 * 7)
    .sort((a, b) => b.upvotes - a.upvotes)
    .slice(0, n);
}

export function timeAgo(hours: number) {
  if (hours < 1) return 'just now';
  if (hours < 24) return `${Math.round(hours)}h ago`;
  const days = Math.round(hours / 24);
  return days === 1 ? '1 day ago' : `${days} days ago`;
}

export const SPACES: Space[] = [
  {
    id: 's1',
    title: 'Should JAAGO expand beyond Bhubaneswar?',
    host: 'Ananya',
    speakers: ['Ananya (Host)', 'Dr. Meena', 'Rohan'],
    listeners: 42,
    status: 'LIVE',
    when: 'Started 18 min ago',
    theme: 'Village Dev',
  },
  {
    id: 's2',
    title: 'Monsoon plantation planning — which saplings survive?',
    host: 'Rohan',
    speakers: ['Rohan (Host)', 'Neha'],
    listeners: 0,
    status: 'SCHEDULED',
    when: 'Tomorrow · 7:00 PM',
    theme: 'Environment',
  },
  {
    id: 's3',
    title: 'Running a health camp on ₹0 budget',
    host: 'Dr. Meena',
    speakers: ['Dr. Meena (Host)', 'Eshani', 'Aditya'],
    listeners: 118,
    status: 'ENDED',
    when: 'Ended 2 days ago · 118 listened',
    theme: 'Health',
  },
];

export const POLLS: Poll[] = [
  {
    id: 'pl1',
    question: "What should be JAAGO's next major event?",
    setBy: 'Admin',
    status: 'LIVE',
    endsIn: 'Ends in 2 days',
    options: [
      { id: 'o1', label: 'Plantation Drive', emoji: '🌱', votes: 91, tone: 'green' },
      { id: 'o2', label: 'Health Camp', emoji: '❤️', votes: 35, tone: 'pink' },
      { id: 'o3', label: 'Book Drive', emoji: '📖', votes: 21, tone: 'blue' },
    ],
  },
  {
    id: 'pl2',
    question: 'Best time slot for weekend teaching missions?',
    setBy: 'Admin',
    status: 'ENDED',
    endsIn: 'Ended 4 days ago',
    options: [
      { id: 'o1', label: 'Saturday 8–10 AM', emoji: '🌅', votes: 128, tone: 'yellow' },
      { id: 'o2', label: 'Saturday 4–6 PM', emoji: '🌇', votes: 74, tone: 'pink' },
      { id: 'o3', label: 'Sunday 9–11 AM', emoji: '☀️', votes: 96, tone: 'blue' },
    ],
  },
];

export const OFFICIAL_UPDATES: OfficialUpdate[] = [
  {
    id: 'u1',
    title: 'Hall of Fame resets on August 1st',
    body: 'Yearly scores reset every August 1st. Legends keep their badge forever.',
    date: '2 days ago',
  },
  {
    id: 'u2',
    title: 'New: Verified hours via QR attendance',
    body: 'Local admins now scan your ID QR at events — hours and points are credited in under 3 seconds.',
    date: '5 days ago',
  },
  {
    id: 'u3',
    title: 'Community Guidelines updated',
    body: '3 distinct reports now auto-hide a post for review. Please report, don’t argue.',
    date: '1 week ago',
  },
];

export const PEOPLE: Person[] = [
  { id: 'pp1', name: 'Ananya Patnaik', avatar: AV.ananya, org: 'SOA ITER, CSE', badge: '👑 Legend', score: 980 },
  { id: 'pp2', name: 'Rohan Mishra', avatar: AV.rohan, org: 'Local Volunteer', badge: '💎 JAAGO Gem', score: 940 },
  { id: 'pp3', name: 'Dr. Meena', avatar: AV.meena, org: 'SOA Faculty', badge: '💎 JAAGO Gem', score: 920 },
  { id: 'pp4', name: 'Aditya Rao', avatar: AV.aditya, org: 'SOA ITER, ECE', badge: '💎 JAAGO Gem', score: 900 },
  { id: 'pp5', name: 'Eshani Nanda', avatar: AV.eshani, org: 'KIIT University', badge: '🧑‍🏫 Mentor', score: 540 },
  { id: 'pp6', name: 'Priya Sahu', avatar: AV.priya, org: 'ITER CSE', badge: '🎯 Contributor', score: 360 },
];

export const COMMUNITY_GUIDELINES = [
  'Be kind. Critique ideas, never people.',
  'No spam, self-promotion or fundraising links — JAAGO is in-kind only.',
  'Protect privacy: no photos of children or patients without consent.',
  'Report, don’t argue. 3 reports auto-hide a post for admin review.',
  'Rate limits: 5 posts a day, 10 replies an hour.',
];

/* ─────────────────────────── Reply threads ─────────────────────────── */

export interface Reply {
  id: string;
  author: string;
  avatar: string;
  org: string;
  text: string;
  hoursAgo: number;
  likes: number;
  children: Reply[];
}

const REPLY_LINES = [
  'Count me in — I can bring two friends from my hostel this weekend.',
  'Love this. Have we checked with the local panchayat for permission first?',
  'We tried something similar last semester; the key was a fixed weekly slot so people show up.',
  'I can design the posters and a WhatsApp flyer if someone shares the details.',
  'What materials do we need? Happy to pool funds from our department club.',
  'This is exactly what the area needs. Tagging the Eco Club coordinators.',
  'Could we pilot it in one ward first and measure the turnout?',
  'Agree with this — and let’s log hours so volunteers get verified credit.',
  'I live nearby and can be the on-ground point of contact.',
  'Good point. Let’s add it to the agenda for the next JAAGO Space.',
];

const hashStr = (s: string) => {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
};

/** Deterministic seed thread for a discussion (mock data until the API is wired). */
export function buildThread(post: Discussion): Reply[] {
  const seed = hashStr(post.id);
  const pick = (n: number, k: number) => (seed + k * 2654435761) % n;
  const top = Math.min(post.replies, 2 + (seed % 3));
  const mk = (k: number, depth: number): Reply => {
    const person = PEOPLE[pick(PEOPLE.length, k)];
    const childCount = depth === 0 ? pick(3, k + 7) : depth === 1 ? pick(2, k + 11) : 0;
    return {
      id: `${post.id}-r${depth}-${k}`,
      author: person.name,
      avatar: person.avatar,
      org: person.org,
      text: REPLY_LINES[pick(REPLY_LINES.length, k + depth * 5)],
      hoursAgo: Math.max(0, post.hoursAgo - 1 - pick(Math.max(1, post.hoursAgo), k)),
      likes: pick(40, k + 3),
      children: Array.from({ length: childCount }, (_, j) => mk(k * 10 + j + 1, depth + 1)),
    };
  };
  return Array.from({ length: top }, (_, k) => mk(k + 1, 0));
}

export function countReplies(list: Reply[]): number {
  return list.reduce((n, r) => n + 1 + countReplies(r.children), 0);
}

/* ─────────────────────────── Voices groups ─────────────────────────── */

export interface VoiceGroup {
  id: string;
  name: string;
  theme: ThemeKey;
  members: number;
  color: string;
  blurb: string;
  lead: string;
  /** Cover photo (header) and profile photo — JAAGO field photos from public/images/helix. */
  cover: string;
  avatar: string;
}

export const VOICE_GROUPS: VoiceGroup[] = [
  { id: 'vg1', name: 'Creative Crew', theme: 'Self-Refinement', members: 73, color: '#7c3aed', lead: 'Media team', blurb: 'Designers, photographers and writers who tell the story of every mission.', cover: '/images/helix/SaveClip.App_642506116_18073882766154682_838458477175128938_n.webp', avatar: '/images/helix/SaveClip.App_649010028_18081086954360735_4300070943715985404_n.webp' },
  { id: 'vg2', name: 'Green Odisha', theme: 'Environment', members: 214, color: '#16a34a', lead: 'Eco Club', blurb: 'Plantations, clean-ups and waste audits from campus to Chandaka.', cover: '/images/helix/SaveClip.App_651552727_18145498417471873_4636608831992053109_n.webp', avatar: '/images/helix/SaveClip.App_651348930_18241094647307116_4867720091668544911_n.webp' },
  { id: 'vg3', name: 'Shakti Circle', theme: 'Women Empowerment', members: 128, color: '#db2777', lead: 'Women Empowerment pillar', blurb: 'Skills, safety and self-help-group support for women.', cover: '/images/helix/SaveClip.App_650081396_18126046816500063_821432827795179504_n.webp', avatar: '/images/helix/SaveClip.App_565713121_18102866878625533_5090506917215687184_n.webp' },
  { id: 'vg4', name: 'Teach for Basti', theme: 'Education', members: 186, color: '#2563eb', lead: 'Bright Minds', blurb: 'Weekend classes and reading circles in urban slums.', cover: '/images/helix/SaveClip.App_649237557_18174882811387535_1894099333150907913_n.webp', avatar: '/images/helix/SaveClip.App_622420030_18110847520644572_8852242916214993132_n.webp' },
  { id: 'vg5', name: 'Health Saathi', theme: 'Health', members: 97, color: '#dc2626', lead: 'Health pillar', blurb: 'Health camps, blood drives and first-aid trainings.', cover: '/images/helix/SaveClip.App_574266191_18104978689625533_8739440472249721934_n.webp', avatar: '/images/helix/SaveClip.App_650001650_18085972243980994_7748094363573801615_n.webp' },
  { id: 'vg6', name: 'Gaon Connect', theme: 'Village Dev', members: 88, color: '#ea580c', lead: 'Village Development pillar', blurb: 'Village development, water literacy and rural libraries.', cover: '/images/helix/SaveClip.App_573337519_18104978716625533_2753160201033225368_n.webp', avatar: '/images/helix/SaveClip.App_632172291_18039652070748347_5592857520736638264_n.webp' },
];

/* ── Live-feed demo: posts that "arrive" while the page is open (X-style "new posts" pill) ── */
export const INCOMING_POSTS: Discussion[] = [
  {
    id: 'in1',
    kind: 'Question',
    theme: 'Environment',
    title: 'Who has spare gloves for Sunday’s campus clean-up?',
    excerpt: 'We are 40 volunteers and have 25 pairs. If your hostel wing has extras, drop them at the JAAGO desk by Saturday evening.',
    author: 'Priya',
    avatar: AV.priya,
    org: 'ITER CSE',
    badge: '🎯 Contributor',
    upvotes: 3,
    replies: 1,
    views: 18,
    shares: 0,
    hoursAgo: 0,
  },
  {
    id: 'in2',
    kind: 'Story',
    theme: 'Education',
    title: 'Riya read her first full page aloud today',
    excerpt: 'Six weeks of Saturday sessions at Sundarpada and she finished the whole page without help. The class clapped for a full minute.',
    author: 'Eshani',
    avatar: AV.eshani,
    org: 'KIIT University',
    badge: '🧑‍🏫 Mentor',
    upvotes: 9,
    replies: 2,
    views: 41,
    shares: 1,
    hoursAgo: 0,
  },
  {
    id: 'in3',
    kind: 'Idea Pitch',
    theme: 'Health',
    title: 'Blood-group cards for every hostel floor',
    excerpt: 'A laminated card per floor listing willing donors by blood group, so emergencies do not depend on one WhatsApp forward.',
    author: 'Rohan',
    avatar: AV.rohan,
    org: 'Local Volunteer',
    badge: '💎 JAAGO Gem',
    upvotes: 5,
    replies: 0,
    views: 22,
    shares: 0,
    hoursAgo: 0,
  },
];

/** Short lines for the live activity ticker. */
export const ACTIVITY_VERBS = ['replied to', 'upvoted', 'saved', 'shared'] as const;
