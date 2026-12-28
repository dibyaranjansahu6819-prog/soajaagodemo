// SOA JAAGO — Centralized Mock Data Layer
// All statistics, members, events, missions used across the entire application

// ============ TYPES ============
export type Role = 'member' | 'teacher' | 'main-admin' | 'local-admin';
export type EventStatus = 'LIVE' | 'UPCOMING' | 'COMPLETED';
export type MissionStatus = 'Ongoing' | 'Completed' | 'Upcoming';
export type RequestStatus = 'PENDING' | 'APPROVED' | 'REJECTED';
export type BadgeTier = 'Seedling' | 'Awakened' | 'Active' | 'Contributor' | 'Mentor' | 'JAAGO Gem' | 'Legend';

export interface Member {
  id: string;
  name: string;
  email: string;
  avatar: string;
  role: Role;
  profession: 'Student' | 'Working Professional' | 'Local Community';
  college?: string;
  branch?: string;
  year?: string;
  regNo?: string;
  organization?: string;
  area?: string;
  mobile: string;
  score: number;
  badge: BadgeTier;
  rank: number;
  streak: number;
  weeklyPoints: number;
  missionsCompleted: number;
  verifiedHours: number;
  childrenReached: number;
  treesPlanted: number;
  teachingSessions: number;
  bloodDonations: number;
  joinDate: string;
  pillarBreakdown: Record<string, number>;
  pillarScores: Record<string, number>;
}

/** One custom registration question a local admin added on "New poster update". */
export interface RegField {
  label: string;
  type: 'text' | 'number' | 'choice' | 'email' | 'phone';
  required: boolean;
  choices?: string[];
}

export interface EventItem {
  id: string;
  title: string;
  description: string;
  status: EventStatus;
  image: string;
  date: string;
  startTime: string;
  endTime?: string;
  venue: string;
  contact: string;
  category: string;
  actionLabel: string;
  actionRoute: string;
  volunteers?: { current: number; total: number };
  /** Custom registration questions; empty/absent means plain one-click registration. */
  regFields?: RegField[];
}

export interface Mission {
  id: string;
  title: string;
  description: string;
  status: MissionStatus;
  image: string;
  pillar: string;
  location: string;
  startDate: string;
  endDate: string;
  volunteers: { current: number; total: number };
  score: number;
}

export interface VoicesPost {
  id: string;
  author: string;
  avatar: string;
  org: string;
  badge: string;
  pillar: string;
  flair: string;
  title: string;
  excerpt: string;
  upvotes: number;
  replies: number;
  views: number;
  timeAgo: string;
  image?: string;
}

export interface Legend {
  id: string;
  name: string;
  org: string;
  avatar: string;
  score: number;
  hours: number;
  missions: number;
  quote: string;
}

export interface PledgeCard {
  id: string;
  name: string;
  avatar: string;
  date: string;
  pledge: string;
}

export interface ApprovalRequest {
  id: string;
  type: 'poster' | 'event' | 'certificate' | 'hours' | 'donation' | 'photo';
  title: string;
  details: string;
  submittedBy: string;
  submittedOn: string;
  status: RequestStatus;
  eventVenue?: string;
  eventDate?: string;
}

export interface SOSAlert {
  id: string;
  active: boolean;
  type: string;
  message: string;
  location: string;
  resolvedAt?: string;
  respondedCount: number;
}

export interface GalleryItem {
  id: string;
  image: string;
  title: string;
  category: string;
  pillar: string;
}

export interface ImpactStory {
  id: string;
  title: string;
  excerpt: string;
  image: string;
  author: string;
}

export interface VerifiedRecord {
  rank: number;
  name: string;
  categoryOrg: string;
  verifiedHours: number;
  initiatives: number;
  topPillar: string;
  topPillarColor: string;
  badge: string;
  badgeColor: string;
  certificates: number;
}

// ============ BADGE TIERS ============
export const BADGE_TIERS: { tier: BadgeTier; minPoints: number; emoji: string; reward: string }[] = [
  { tier: 'Seedling', minPoints: 0, emoji: '🌱', reward: 'Just joined' },
  { tier: 'Awakened', minPoints: 50, emoji: '🌟', reward: 'Digital badge' },
  { tier: 'Active', minPoints: 150, emoji: '🔥', reward: 'Profile highlight' },
  { tier: 'Contributor', minPoints: 300, emoji: '🎯', reward: 'Featured on Top Contributors' },
  { tier: 'Mentor', minPoints: 500, emoji: '🧑‍🏫', reward: 'Digital QR-verified certificate' },
  { tier: 'JAAGO Gem', minPoints: 750, emoji: '💎', reward: 'Branded merch + certificate' },
  { tier: 'Legend', minPoints: 1000, emoji: '👑', reward: 'Medal/Trophy + Merch + Certificate + Hall of Fame' },
];

export function getBadgeForScore(score: number): BadgeTier {
  for (let i = BADGE_TIERS.length - 1; i >= 0; i--) {
    if (score >= BADGE_TIERS[i].minPoints) return BADGE_TIERS[i].tier;
  }
  return 'Seedling';
}

export function getNextBadge(score: number) {
  const currentIdx = BADGE_TIERS.findIndex(b => b.tier === getBadgeForScore(score));
  if (currentIdx < BADGE_TIERS.length - 1) {
    const next = BADGE_TIERS[currentIdx + 1];
    return { tier: next.tier, emoji: next.emoji, pointsNeeded: next.minPoints - score };
  }
  return null;
}

// ============ EIGHT PILLARS ============
export const EIGHT_PILLARS = [
  'Self-Refinement',
  'Village Development',
  'Education',
  'Environment',
  'Health',
  'Deliverance from Addiction',
  'Eradication of Evil Customs',
  'Women Empowerment',
] as const;

// ============ GLOBAL STATS ============
export const GLOBAL_STATS = {
  peopleReached: 1250,
  treesPlanted: 3200,
  activeVolunteers: 180,
  missionsCompleted: 42,
  donors: 342,
  totalMembers: 812,
  activeMissions: 42,
  eventsConducted: 156,
  volunteerHoursLogged: 38400,
  itemsDonated: 1200,
  healthCamps: 65,
  villagesCovered: 28,
  pledgesTaken: 12842,
};

// ============ SOS STATE ============
export const DEFAULT_SOS: SOSAlert = {
  id: 'sos-1',
  active: true,
  type: 'Blood Emergency',
  message: 'Urgent blood O- required at SUM Hospital, Bhubaneswar',
  location: 'SUM Hospital, Bhubaneswar',
  respondedCount: 28,
};

// ============ DEMO MEMBERS ============
export const DEMO_MEMBERS: Member[] = [
  {
    id: 'm1',
    name: 'Rohan Mishra',
    email: 'rohan@soa.ac.in',
    avatar: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=150&h=150&fit=crop&crop=face',
    role: 'member',
    profession: 'Local Community',
    area: 'Chandaka',
    mobile: '+91 98765 43210',
    score: 420,
    badge: 'Contributor',
    rank: 12,
    streak: 6,
    weeklyPoints: 40,
    missionsCompleted: 14,
    verifiedHours: 38,
    childrenReached: 31,
    treesPlanted: 42,
    teachingSessions: 18,
    bloodDonations: 2,
    joinDate: '2026-03-15',
    pillarBreakdown: { Education: 6, Environment: 5, Relief: 2, Awareness: 1 },
    pillarScores: {
      'Self-Refinement': 40, 'Village Development': 30, 'Education': 85,
      'Environment': 70, 'Health': 25, 'Deliverance from Addiction': 20,
      'Eradication of Evil Customs': 15, 'Women Empowerment': 35,
    },
  },
  {
    id: 'm2',
    name: 'Ananya Patnaik',
    email: 'ananya@soa.ac.in',
    avatar: 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=150&h=150&fit=crop&crop=face',
    role: 'member',
    profession: 'Student',
    college: 'SOA ITER',
    branch: 'B.Tech CSE',
    year: '3rd Year',
    regNo: '2201234567',
    mobile: '+91 87654 32109',
    score: 980,
    badge: 'Mentor',
    rank: 1,
    streak: 12,
    weeklyPoints: 65,
    missionsCompleted: 18,
    verifiedHours: 320,
    childrenReached: 85,
    treesPlanted: 120,
    teachingSessions: 45,
    bloodDonations: 3,
    joinDate: '2025-08-01',
    pillarBreakdown: { Education: 8, Environment: 5, Health: 3, Awareness: 2 },
    pillarScores: {
      'Self-Refinement': 70, 'Village Development': 55, 'Education': 95,
      'Environment': 80, 'Health': 60, 'Deliverance from Addiction': 30,
      'Eradication of Evil Customs': 25, 'Women Empowerment': 65,
    },
  },
];

// ============ DEMO ADMIN ============
export const DEMO_ADMIN = {
  id: 'a1',
  name: 'Riya Sharma',
  email: 'riya@soa.ac.in',
  avatar: 'https://images.unsplash.com/photo-1438761681033-6461ffad8d80?w=150&h=150&fit=crop&crop=face',
  role: 'main-admin' as Role,
  title: 'Core Committee Lead',
};

export const DEMO_LOCAL_ADMIN = {
  id: 'la1',
  name: 'Rohan',
  email: 'rohan.la@soa.ac.in',
  avatar: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=150&h=150&fit=crop&crop=face',
  role: 'local-admin' as Role,
  title: 'Event Manager',
};

export const DEMO_TEACHER = {
  id: 't1',
  name: 'Dr. Meena',
  email: 'meena@soa.ac.in',
  avatar: 'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?w=150&h=150&fit=crop&crop=face',
  role: 'teacher' as Role,
  title: 'Faculty Advisor - SOA',
  organization: 'SOA ITER',
  designation: 'Faculty Advisor',
  verified: true,
};

// ============ EVENTS ============
/** A date `offset` days from today, e.g. "18 Nov 2026" — keeps the demo's live and upcoming events current. */
const dayLabel = (offset = 0) =>
  new Date(Date.now() + offset * 864e5).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
// ✎ SAMPLE: live and upcoming events are dated relative to today so they never show past dates as "upcoming".
//   Replace with real dates (from the events table) before launch.
const TODAY_LABEL = dayLabel(0);

export const EVENTS: EventItem[] = [
  {
    // ✎ Teaching drive — JAAGO's core activity. Admins update this poster daily (event team / local admin).
    id: 'e0',
    title: "Today's Teaching Drive — Rural Classrooms",
    description:
      'Volunteers are teaching in rural classrooms today: reading circles, maths games and doubt-clearing for village school children. See what was taught and where, and join the next session.',
    status: 'LIVE',
    image: '/images/drift-wall/SaveClip.App_650918892_18153135322444551_4565135710978126583_n.jpg',
    date: TODAY_LABEL,
    startTime: '10:00 AM',
    endTime: '1:00 PM',
    venue: 'Village schools near Bhubaneswar',
    contact: '+91 674 272 5113',
    category: 'Education',
    actionLabel: 'Explore',
    actionRoute: '/events/e0',
    volunteers: { current: 18, total: 25 },
  },
  {
    id: 'e1',
    title: 'Blood Donation Camp',
    description: 'Join us for a life-saving blood donation camp at SUM Hospital. Every drop counts. Open to all healthy adults aged 18-65.',
    status: 'LIVE',
    image: 'https://images.unsplash.com/photo-1615461066841-6116e61058f4?w=800&h=500&fit=crop',
    date: dayLabel(0),
    startTime: '9:00 AM',
    endTime: '4:00 PM',
    venue: 'SUM Hospital, Bhubaneswar',
    contact: '+91 674 272 5113',
    category: 'Health',
    actionLabel: 'Explore the drive',
    actionRoute: '/events/e1',
    volunteers: { current: 45, total: 100 },
  },
  {
    id: 'e2',
    title: 'Mega Plantation Drive',
    description: 'Help us plant 500 saplings across the Lingraj Forest Belt. Bring your friends, family, and a spirit for green change!',
    status: 'UPCOMING',
    image: 'https://images.unsplash.com/photo-1542601906990-b4d3fb778b09?w=800&h=500&fit=crop',
    date: dayLabel(4),
    startTime: '7:00 AM',
    endTime: '12:00 PM',
    venue: 'Lingraj Forest Belt, Bhubaneswar',
    contact: '+91 674 272 5113',
    category: 'Environment',
    actionLabel: 'Register now',
    actionRoute: '/events/e2',
    volunteers: { current: 120, total: 200 },
  },
  {
    id: 'e3',
    title: 'Teaching Mission — Sundarpada',
    description: 'Completed teaching mission at Sundarpada village school. 30 children benefited from a 2-week intensive learning program.',
    status: 'COMPLETED',
    image: 'https://images.unsplash.com/photo-1497633762265-9d179a990aa6?w=800&h=500&fit=crop',
    date: '10 Jan 2026',
    startTime: '10:00 AM',
    venue: 'Sundarpada Village School',
    contact: '+91 674 272 5113',
    category: 'Education',
    actionLabel: 'View details',
    actionRoute: '/events/e3',
    volunteers: { current: 25, total: 25 },
  },
  {
    id: 'e4',
    title: 'Anti-Addiction Awareness Rally',
    description: 'A community awareness rally spreading the message of addiction-free living across Bhubaneswar.',
    status: 'UPCOMING',
    image: 'https://images.unsplash.com/photo-1529390079861-591de354faf5?w=800&h=500&fit=crop',
    date: dayLabel(10),
    startTime: '4:00 PM',
    venue: 'Master Canteen Square, Bhubaneswar',
    contact: '+91 674 272 5113',
    category: 'Awareness',
    actionLabel: 'Join rally',
    actionRoute: '/events/e4',
    volunteers: { current: 25, total: 50 },
  },
  {
    id: 'e5',
    title: 'Poster Making Competition',
    description: 'Express your creativity! Create posters highlighting social issues and win exciting prizes.',
    status: 'UPCOMING',
    image: 'https://images.unsplash.com/photo-1513364776144-60967b0f800f?w=800&h=500&fit=crop',
    date: dayLabel(7),
    startTime: '2:00 PM',
    venue: 'SOA ITER Campus',
    contact: '+91 674 272 5113',
    category: 'Arts & Awareness',
    actionLabel: 'Participate',
    actionRoute: '/events/e5',
  },
];

// ============ MISSIONS ============
export const MISSIONS: Mission[] = [
  {
    id: 'mi1',
    title: 'Bright Minds – After School Learning Program',
    description: 'After-school educational support for underprivileged children at Khandagiri slum.',
    status: 'Ongoing',
    image: 'https://images.unsplash.com/photo-1503676260728-1c00da094a0b?w=600&h=400&fit=crop',
    pillar: 'Education',
    location: 'Khandagiri Slum, Bhubaneswar',
    startDate: '10 Feb 2026',
    endDate: '30 Apr 2026',
    volunteers: { current: 150, total: 230 },
    score: 40,
  },
  {
    id: 'mi2',
    title: 'Green Bhubaneswar – Mega Plantation Drive',
    description: 'Large-scale tree plantation across the Lingraj Forest Belt to restore green cover.',
    status: 'Ongoing',
    image: 'https://images.unsplash.com/photo-1542601906990-b4d3fb778b09?w=600&h=400&fit=crop',
    pillar: 'Environment',
    location: 'Lingraj Forest Belt, Bhubaneswar',
    startDate: '05 Jan 2026',
    endDate: '28 Mar 2026',
    volunteers: { current: 190, total: 150 },
    score: 25,
  },
  {
    id: 'mi3',
    title: 'Health for All – Free Health Checkup Camp',
    description: 'Free health checkup and consultation camp serving rural communities.',
    status: 'Ongoing',
    image: 'https://images.unsplash.com/photo-1576091160399-112ba8d25d1d?w=600&h=400&fit=crop',
    pillar: 'Health',
    location: 'Tankapani Village, Bhubaneswar',
    startDate: '22 Feb 2026',
    endDate: '23 Feb 2026',
    volunteers: { current: 75, total: 100 },
    score: 35,
  },
];

// ============ RECENT MISSIONS (for member dashboard) ============
export const RECENT_MEMBER_MISSIONS = [
  { id: 'rm1', title: 'Teach & Mentor — Sundarpada', status: 'Completed', date: '12 Mar 2027', hours: 6, score: 40, image: 'https://images.unsplash.com/photo-1497633762265-9d179a990aa6?w=200&h=150&fit=crop' },
  { id: 'rm2', title: 'Green Mission — Campus Drive', status: 'Completed', date: '5 Mar 2027', hours: 3, score: 25, image: 'https://images.unsplash.com/photo-1542601906990-b4d3fb778b09?w=200&h=150&fit=crop' },
  { id: 'rm3', title: 'Relief Mission — Puri', status: 'Completed', date: '24 Feb 2027', hours: 5, score: 35, image: 'https://images.unsplash.com/photo-1488521787991-ed7bbaae773c?w=200&h=150&fit=crop' },
];

export const UPCOMING_FOR_YOU = [
  { id: 'uf1', title: 'Health Camp — Khandagiri', pillar: 'Health', date: '20 Oct 2027', volunteers: { current: 8, total: 15 }, action: 'Join Mission', image: 'https://images.unsplash.com/photo-1576091160399-112ba8d25d1d?w=200&h=150&fit=crop' },
  { id: 'uf2', title: 'Poster Making Competition', pillar: 'Arts & Awareness', date: '25 Oct 2027', action: 'Participate', image: 'https://images.unsplash.com/photo-1513364776144-60967b0f800f?w=200&h=150&fit=crop' },
  { id: 'uf3', title: 'Anti-Addiction Awareness Rally', pillar: 'Awareness', date: '28 Oct 2027', volunteers: { current: 25, total: 50 }, action: 'View Details', image: 'https://images.unsplash.com/photo-1529390079861-591de354faf5?w=200&h=150&fit=crop' },
];

// ============ VOICES ============
export const VOICES_POSTS: VoicesPost[] = [
  {
    id: 'v1', author: 'Ananya Patnaik', avatar: 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=100&h=100&fit=crop&crop=face',
    org: 'SOA ITER', badge: '🎯 Contributor', pillar: 'Education', flair: '📚 Education',
    title: 'Teaching Today, Brighter Tomorrows', excerpt: 'Spent a day at the village school in Kalarabadi. The children were so curious and eager to learn. How can we scale this to more villages?',
    upvotes: 124, replies: 32, views: 890, timeAgo: '3 days ago',
  },
  {
    id: 'v2', author: 'Rohan Mishra', avatar: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=100&h=100&fit=crop&crop=face',
    org: 'Local Volunteer', badge: '🔥 Active', pillar: 'Environment', flair: '🌱 Environment',
    title: '500 Trees Stronger 🌿', excerpt: 'Our plantation drive at Chandaka was a huge success! 500 saplings, 60+ volunteers, and endless hope for a greener Bhubaneswar.',
    upvotes: 89, replies: 26, views: 654, timeAgo: '5 days ago',
  },
  {
    id: 'v3', author: 'Eshani Nanda', avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=100&h=100&fit=crop&crop=face',
    org: 'KIIT University', badge: '🌟 Awakened', pillar: 'Health', flair: '🩺 Health',
    title: 'Health is a Human Right ❤️', excerpt: 'Volunteered at a free health camp near Kalaraba Nagar. Met so many inspiring people. Grateful to be part of something that cares.',
    upvotes: 67, replies: 18, views: 432, timeAgo: '1 week ago',
  },
  {
    id: 'v4', author: 'Priyanshu Das', avatar: 'https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?w=100&h=100&fit=crop&crop=face',
    org: 'SOA NSS', badge: '🌱 Seedling', pillar: 'Community', flair: '🤝 Community',
    title: 'Waste Management in Hostels', excerpt: 'How can we improve waste segregation in SOA hostels? Sharing a few ideas and would love to hear your suggestions!',
    upvotes: 45, replies: 41, views: 320, timeAgo: '1 week ago',
  },
];

// ============ LEGENDS ============
export const LEGENDS: Legend[] = [
  { id: 'l1', name: 'Ananya Patnaik', org: 'SOA ITER, CSE', avatar: 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=150&h=150&fit=crop&crop=face', score: 980, hours: 320, missions: 18, quote: '"Education is not charity, it\'s an investment in equal opportunities."' },
  { id: 'l2', name: 'Rohan Mishra', org: 'Local Volunteer, Chandaka', avatar: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=150&h=150&fit=crop&crop=face', score: 940, hours: 380, missions: 16, quote: '"A greener tomorrow begins with our small actions today."' },
  { id: 'l3', name: 'Dr. Meena', org: 'Faculty Advisor - SOA', avatar: 'https://images.unsplash.com/photo-1573496359142-b8d87734a5a2?w=150&h=150&fit=crop&crop=face', score: 920, hours: 360, missions: 14, quote: '"Healthy communities create stronger, happier tomorrows."' },
  { id: 'l4', name: 'Aditya Rao', org: 'SOA ITER, ECE', avatar: 'https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?w=150&h=150&fit=crop&crop=face', score: 900, hours: 310, missions: 13, quote: '"Real change happens when people come together."' },
];

// ============ PLEDGES ============
export const PLEDGES: PledgeCard[] = [
  { id: 'p1', name: 'Priya Sahu', avatar: 'https://images.unsplash.com/photo-1438761681033-6461ffad8d80?w=80&h=80&fit=crop&crop=face', date: '10 Mar 2026', pledge: '"I pledge to volunteer 2 hours every month for my community."' },
  { id: 'p2', name: 'Arjun Das', avatar: 'https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?w=80&h=80&fit=crop&crop=face', date: '08 Mar 2026', pledge: '"I pledge to teach, support and uplift at least one student this year."' },
  { id: 'p3', name: 'Neha Verma', avatar: 'https://images.unsplash.com/photo-1544005313-94ddf0286df2?w=80&h=80&fit=crop&crop=face', date: '06 Mar 2026', pledge: '"I pledge to plant at least 5 trees this year and inspire my friends to do the same."' },
  { id: 'p4', name: 'Vikram Singh', avatar: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=80&h=80&fit=crop&crop=face', date: '04 Mar 2026', pledge: '"I pledge to donate books and stationery to underprivileged students every semester."' },
];

// ============ GALLERY ============
export const GALLERY_ITEMS: GalleryItem[] = [
  { id: 'g1', image: 'https://images.unsplash.com/photo-1503676260728-1c00da094a0b?w=400&h=300&fit=crop', title: 'Bright Minds in Action', category: 'Education', pillar: 'Education' },
  { id: 'g2', image: 'https://images.unsplash.com/photo-1542601906990-b4d3fb778b09?w=400&h=300&fit=crop', title: 'Planting a Greener Bhubaneswar', category: 'Environment', pillar: 'Environment' },
  { id: 'g3', image: 'https://images.unsplash.com/photo-1576091160399-112ba8d25d1d?w=400&h=300&fit=crop', title: 'Community Health Camp at Tankapani', category: 'Health', pillar: 'Health' },
  { id: 'g4', image: 'https://images.unsplash.com/photo-1532996122724-e3c354a0b15b?w=400&h=300&fit=crop', title: 'Clean City Drive', category: 'Cleanliness', pillar: 'Environment' },
  { id: 'g5', image: 'https://images.unsplash.com/photo-1529156069898-49953e39b3ac?w=400&h=300&fit=crop', title: 'Joy Beyond Classrooms', category: 'Arts & Culture', pillar: 'Education' },
  { id: 'g6', image: 'https://images.unsplash.com/photo-1488521787991-ed7bbaae773c?w=400&h=300&fit=crop', title: 'Village Empowerment Initiative', category: 'Rural Development', pillar: 'Village Development' },
  { id: 'g7', image: 'https://images.unsplash.com/photo-1559027615-cd4628902d4a?w=400&h=300&fit=crop', title: 'Spreading Smiles with Our Elders', category: 'Social Inclusion', pillar: 'Health' },
  { id: 'g8', image: 'https://images.unsplash.com/photo-1548199973-03cce0bbc87b?w=400&h=300&fit=crop', title: 'Paws for a Better Tomorrow', category: 'Animal Welfare', pillar: 'Environment' },
];

// ============ IMPACT STORIES ============
export const IMPACT_STORIES: ImpactStory[] = [
  { id: 's1', title: 'From Classrooms to Confidence', excerpt: 'How weekly tutoring sessions transformed the lives of 30 children in Sundarpada.', image: 'https://images.unsplash.com/photo-1503676260728-1c00da094a0b?w=400&h=250&fit=crop', author: 'Team JAAGO' },
  { id: 's2', title: 'Green Revival at Chandaka', excerpt: 'The story of 500 saplings and the community that came together to plant them.', image: 'https://images.unsplash.com/photo-1542601906990-b4d3fb778b09?w=400&h=250&fit=crop', author: 'Rohan Mishra' },
  { id: 's3', title: 'A Village\'s Journey to Health', excerpt: 'How JAAGO\'s health camps brought primary healthcare to remote villages around Bhubaneswar.', image: 'https://images.unsplash.com/photo-1576091160399-112ba8d25d1d?w=400&h=250&fit=crop', author: 'Dr. Meena' },
];

// ============ APPROVAL REQUESTS ============
export const APPROVAL_REQUESTS: ApprovalRequest[] = [
  { id: 'ar1', type: 'hours', title: 'Aditya Polai', details: '6 hrs @ Teach & Mentor (Sundarpada)', submittedBy: 'Aditya Polai', submittedOn: '12 Oct 2026 10:24 AM', status: 'PENDING' },
  { id: 'ar2', type: 'hours', title: 'Sneha Das', details: '3 hrs @ Green Mission (Campus)', submittedBy: 'Sneha Das', submittedOn: '11 Oct 2026 04:18 PM', status: 'PENDING' },
  { id: 'ar3', type: 'photo', title: 'Photo proof: Blood donation', details: 'Submitted by Rohan Patnaik', submittedBy: 'Rohan Patnaik', submittedOn: '10 Oct 2026 02:32 PM', status: 'PENDING' },
  { id: 'ar4', type: 'donation', title: 'Donation: 12 books by Rahul Patel', details: 'Books & notebooks', submittedBy: 'Rahul Patel', submittedOn: '09 Oct 2026 11:20 AM', status: 'PENDING' },
  { id: 'ar5', type: 'hours', title: 'Priya Mishra', details: '4 hrs @ Health Camp (Khandagiri)', submittedBy: 'Priya Mishra', submittedOn: '09 Oct 2026 10:11 AM', status: 'PENDING' },
];

// ============ LOCAL ADMIN REQUESTS ============
export const LOCAL_ADMIN_REQUESTS: ApprovalRequest[] = [
  { id: 'lar1', type: 'poster', title: 'Blood Donation Camp Poster', details: 'SUM Hospital • 22 Feb 2026', submittedBy: 'Rohan (Media Team)', submittedOn: '2 hours ago', status: 'PENDING', eventVenue: 'SUM Hospital', eventDate: '22 Feb 2026' },
  { id: 'lar2', type: 'poster', title: 'Plantation Drive Poster', details: 'KIIT Forest Belt • 05 Jan 2026', submittedBy: 'Rohan (Media Team)', submittedOn: '3 days ago', status: 'APPROVED', eventVenue: 'KIIT Forest Belt', eventDate: '05 Jan 2026' },
  { id: 'lar3', type: 'poster', title: 'Health Camp Photos', details: 'Tankapani Village • 22 Feb 2026', submittedBy: 'Rohan (Media Team)', submittedOn: '5 days ago', status: 'APPROVED', eventVenue: 'Tankapani Village', eventDate: '22 Feb 2026' },
];

// ============ VERIFIED RECORDS (Faculty) ============
export const VERIFIED_RECORDS: VerifiedRecord[] = [
  { rank: 1, name: 'Aditya Polai', categoryOrg: 'SOM CSE', verifiedHours: 129, initiatives: 14, topPillar: 'Education', topPillarColor: '#f97316', badge: 'Contributor', badgeColor: '#22c55e', certificates: 6 },
  { rank: 2, name: 'Sneha Das', categoryOrg: 'SOM ECE', verifiedHours: 94, initiatives: 11, topPillar: 'Environment', topPillarColor: '#22c55e', badge: 'Green Hero', badgeColor: '#22c55e', certificates: 5 },
  { rank: 3, name: 'Rohan Prranka', categoryOrg: 'Local Volunteer', verifiedHours: 78, initiatives: 9, topPillar: 'Health', topPillarColor: '#ef4444', badge: 'Health Champion', badgeColor: '#ef4444', certificates: 4 },
  { rank: 4, name: 'Priya Mishra', categoryOrg: 'SOM Biotech', verifiedHours: 64, initiatives: 8, topPillar: 'Women Empowerment', topPillarColor: '#3b82f6', badge: 'Community Educator', badgeColor: '#3b82f6', certificates: 3 },
  { rank: 5, name: 'Arjun Nayak', categoryOrg: 'NGO Partner', verifiedHours: 52, initiatives: 6, topPillar: 'Rural Development', topPillarColor: '#8b5cf6', badge: 'Active Volunteer', badgeColor: '#8b5cf6', certificates: 3 },
];

// ============ ACTIVITY FEED (Admin) ============
export const ACTIVITY_FEED = [
  { id: 'af1', color: '#22c55e', icon: '🟢', text: 'Sneha Das completed Green Mission — Campus Drive', meta: '6 hours of volunteering  |  2 hrs ago' },
  { id: 'af2', color: '#3b82f6', icon: '🔵', text: 'New member registered: Arjun Nayak, ECE 1st Year', meta: '4 hrs ago' },
  { id: 'af3', color: '#ef4444', icon: '🔴', text: 'Mission "Teach & Mentor — Sundarpada" created by Admin', meta: 'Yesterday, 6:30 PM' },
  { id: 'af4', color: '#8b5cf6', icon: '🟣', text: 'Certificate generated for Blood Donation Camp', meta: 'Yesterday, 4:15 PM' },
  { id: 'af5', color: '#06b6d4', icon: '🔵', text: 'Rahul Patel donated 12 books and 3 school bags', meta: 'Books & notebooks  |  Yesterday' },
];

// ============ ENGAGEMENT DATA (Admin Charts) ============
export const ENGAGEMENT_TREEMAP = [
  { name: 'Education', value: 1240, color: '#3b82f6' },
  { name: 'Environment', value: 980, color: '#22c55e' },
  { name: 'Health', value: 620, color: '#ef4444' },
  { name: 'Competitions', value: 430, color: '#f97316' },
  { name: 'Awareness', value: 360, color: '#8b5cf6' },
  { name: 'Quiz', value: 280, color: '#06b6d4' },
  { name: 'Arts', value: 220, color: '#ec4899' },
  { name: 'Relief', value: 190, color: '#eab308' },
];

export const PAGE_ANALYTICS = [
  { name: 'Events Page', views: 2340 },
  { name: 'Missions Page', views: 1890 },
  { name: 'Community (Voices)', views: 1560 },
  { name: 'Leaderboard', views: 1230 },
  { name: 'Impact Dashboard', views: 980 },
  { name: 'Certificates', views: 720 },
  { name: 'Donate Page', views: 480 },
];

// ============ GROWTH DATA (Faculty Charts) ============
export const VOLUNTEER_GROWTH = [
  { month: 'Aug 2026', totalMembers: 180, activeVolunteers: 90, missions: 5 },
  { month: 'Sep 2026', totalMembers: 280, activeVolunteers: 160, missions: 12 },
  { month: 'Oct 2026', totalMembers: 420, activeVolunteers: 250, missions: 20 },
  { month: 'Nov 2026', totalMembers: 560, activeVolunteers: 350, missions: 28 },
  { month: 'Dec 2026', totalMembers: 680, activeVolunteers: 430, missions: 35 },
  { month: 'Jan 2027', totalMembers: 812, activeVolunteers: 532, missions: 42 },
];

// ============ PILLAR HOURS (Faculty) ============
export const PILLAR_HOURS = [
  { pillar: 'Education', hours: 450 },
  { pillar: 'Environment Protection', hours: 320 },
  { pillar: 'Health', hours: 180 },
  { pillar: 'Women Empowerment', hours: 120 },
  { pillar: 'Livelihood & Skill Development', hours: 90 },
  { pillar: 'Self-Refinement', hours: 80 },
  { pillar: 'Eradication of Evil Customs', hours: 60 },
];

// ============ SDG ALIGNMENT ============
export const SDG_CARDS = [
  { number: 1, title: 'NO POVERTY', color: '#e5243b' },
  { number: 3, title: 'GOOD HEALTH AND WELL-BEING', color: '#4c9f38' },
  { number: 4, title: 'QUALITY EDUCATION', color: '#c5192d' },
  { number: 5, title: 'GENDER EQUALITY', color: '#ff3a21' },
  { number: 6, title: 'CLEAN WATER AND SANITATION', color: '#26bde2' },
  { number: 11, title: 'SUSTAINABLE CITIES AND COMMUNITIES', color: '#fd9d24' },
  { number: 13, title: 'CLIMATE ACTION', color: '#3f7e44' },
  { number: 15, title: 'LIFE ON LAND', color: '#56c02b' },
];

// ============ SROI ============
export const SROI_DATA = {
  total: 1845000,
  breakdown: [
    { label: 'from learning hours', detail: '3,360 children', value: 620000, icon: '📚' },
    { label: 'from blood donation', detail: '48 units', value: 360000, icon: '🩸' },
    { label: 'from environmental impact', detail: '2,100 trees planted', value: 480000, icon: '🌳' },
    { label: 'from community programs', detail: 'camps, skills, movement', value: 385000, icon: '👥' },
  ],
};

// ============ MAP LOCATIONS ============
export const MAP_MARKERS = [
  { lat: 20.2961, lng: 85.8245, type: 'Education', title: 'Sundarpada Teaching Centre', details: '30 children enrolled\nLast session: 2 days ago' },
  { lat: 20.3120, lng: 85.8413, type: 'Environment', title: 'Chandaka Plantation Site', details: '500 saplings planted' },
  { lat: 20.2700, lng: 85.8340, type: 'Health', title: 'Tankapani Health Camp', details: 'Free checkup camp' },
  { lat: 20.3000, lng: 85.8200, type: 'Education', title: 'Khandagiri Learning Center', details: '25 students' },
  { lat: 20.2500, lng: 85.7900, type: 'Village Development', title: 'Jatni Village Project', details: 'Rural development' },
  { lat: 20.3300, lng: 85.8100, type: 'Health', title: 'SUM Hospital Camp', details: 'Blood donation drive' },
  { lat: 20.3500, lng: 85.8300, type: 'Education', title: 'KIIT Area Teaching', details: '15 students' },
  { lat: 20.2800, lng: 85.8500, type: 'Environment', title: 'Lingraj Forest Belt', details: '200 trees planted' },
  { lat: 20.3200, lng: 85.8600, type: 'Community Welfare', title: 'Nandankanan Outreach', details: 'Community welfare program' },
  { lat: 20.2600, lng: 85.8100, type: 'Education', title: 'Biju Patnaik Area School', details: '20 students enrolled' },
];

export const MAP_CENTER: [number, number] = [20.2961, 85.8245];
export const MAP_ZOOM = 12;

// ============ RIDDLE OF THE DAY ============
export interface Riddle {
  id: string;
  type: string;
  question: string;
  hint: string;
  answer: string;
  points: number;
  author: string;
}

export const RIDDLE_OF_THE_DAY: Riddle = {
  id: 'riddle-1',
  type: 'Logic Puzzle',
  question: 'I speak without a mouth and hear without ears. I have no body, but I come alive with wind. What am I?',
  hint: 'Think about sound bouncing back in mountain valleys...',
  answer: 'echo',
  points: 10,
  author: 'JAAGO Brain Arena',
};

// ============ MEMBER CERTIFICATES ============
export interface CertificateItem {
  id: string;
  title: string;
  category: string;
  hours: number;
  issueDate: string;
  credentialId: string;
  issuer: string;
  verified: boolean;
}

export const MEMBER_CERTIFICATES: CertificateItem[] = [
  {
    id: 'cert-1',
    title: 'Community Teaching & Mentorship Certificate',
    category: 'Education',
    hours: 18,
    issueDate: '15 Jan 2026',
    credentialId: 'SOA-JAG-2026-EDU-0481',
    issuer: 'SOA JAAGO Core Committee & Faculty Advisory',
    verified: true,
  },
  {
    id: 'cert-2',
    title: 'Green Mission & Urban Forestry Honor',
    category: 'Environment',
    hours: 12,
    issueDate: '02 Feb 2026',
    credentialId: 'SOA-JAG-2026-ENV-0912',
    issuer: 'SOA JAAGO & Forest Conservation Odisha',
    verified: true,
  },
  {
    id: 'cert-3',
    title: 'Emergency Relief & Disaster Mobilization',
    category: 'Relief',
    hours: 8,
    issueDate: '26 Feb 2026',
    credentialId: 'SOA-JAG-2026-RLF-0155',
    issuer: 'SUM Hospital Red Cross Unit & JAAGO',
    verified: true,
  },
];

// ============ DONATION ITEMS ============
export interface DonationRecord {
  id: string;
  donorName: string;
  itemType: 'Old Books' | 'Clothes' | 'School Bags' | 'Saplings';
  quantity: number;
  dropOffLocation: string;
  status: 'Verified' | 'Pending';
  date: string;
  points: number;
}

export const DONATION_ITEMS: DonationRecord[] = [
  { id: 'dn-1', donorName: 'Rohan Mishra', itemType: 'Old Books', quantity: 15, dropOffLocation: 'ITER Campus Desk', status: 'Verified', date: '04 Mar 2026', points: 15 },
  { id: 'dn-2', donorName: 'Rohan Mishra', itemType: 'School Bags', quantity: 3, dropOffLocation: 'SUM Hospital Desk', status: 'Verified', date: '18 Feb 2026', points: 15 },
  { id: 'dn-3', donorName: 'Sneha Das', itemType: 'Saplings', quantity: 20, dropOffLocation: 'Chandaka Center', status: 'Verified', date: '25 Feb 2026', points: 25 },
  { id: 'dn-4', donorName: 'Rahul Patel', itemType: 'Old Books', quantity: 12, dropOffLocation: 'ITER Campus Desk', status: 'Pending', date: '09 Oct 2026', points: 15 },
];

// ============ AI FLAGGED POSTS ============
export interface FlaggedPost {
  id: string;
  /** a whole post or a reply inside a thread */
  type: 'post' | 'reply';
  author: string;
  /** the trusted member who vouched for the author — contacted if the author is found guilty */
  vouchedBy: string;
  content: string;
  flagReason: string;
  /** members who reported it — the queue shows the most-reported first */
  reports: number;
  /** AI toxicity estimate, 0–1 (0 when only members reported it) */
  score: number;
  date: string;
  status: 'Flagged' | 'Resolved' | 'Banned';
}

// ✎ SAMPLE moderation queue — in production this comes from the `voice_reports` table.
export const AI_FLAGGED_POSTS: FlaggedPost[] = [
  {
    id: 'fp-1',
    type: 'post',
    author: 'JG-2026-0187',
    vouchedBy: 'JG-2026-0044',
    content: 'Exam papers leak link click here for rapid download...',
    flagReason: 'Spam & academic misconduct',
    reports: 9,
    score: 0.94,
    date: '14 Oct 2026',
    status: 'Flagged',
  },
  {
    id: 'fp-2',
    type: 'reply',
    author: 'JG-2026-0203',
    vouchedBy: 'JG-2026-0019',
    content: 'Selling unverified medical supplies near hostel block 4...',
    flagReason: 'Unapproved commercial / medical solicitation',
    reports: 4,
    score: 0.88,
    date: '12 Oct 2026',
    status: 'Flagged',
  },
  {
    id: 'fp-3',
    type: 'reply',
    author: 'JG-2026-0158',
    vouchedBy: 'JG-2026-0002',
    content: 'People from that hostel never show up, don’t bother adding them to the squad…',
    flagReason: 'Harassment or bullying',
    reports: 6,
    score: 0.71,
    date: '13 Oct 2026',
    status: 'Flagged',
  },
  {
    id: 'fp-4',
    type: 'post',
    author: 'JG-2026-0221',
    vouchedBy: 'JG-2026-0044',
    content: 'Here is the phone number of the girl who complained at the camp…',
    flagReason: 'Personal details shared',
    reports: 2,
    score: 0,
    date: '15 Oct 2026',
    status: 'Flagged',
  },
];

// ============ SCORE BREAKDOWN ============
export const SCORE_BREAKDOWN = [
  { pillar: 'Education', points: 140, details: 'Teaching sessions at Sundarpada (60 pts) + Mentoring (40 pts) + Quiz completions (40 pts)' },
  { pillar: 'Environment', points: 110, details: '500 trees plantation (60 pts) + Campus clean drive (50 pts)' },
  { pillar: 'Health', points: 70, details: 'SUM Hospital Blood Camp volunteer (40 pts) + Health Camp check-in (30 pts)' },
  { pillar: 'Self-Refinement & Leadership', points: 60, details: 'Team Leader role (50 pts) + Daily Riddle streak (10 pts)' },
  { pillar: 'Relief & Community', points: 40, details: 'Donations verified (30 pts) + Pledge taken (10 pts)' },
];



// ── Today's teaching log (shown on /events/e0) ──
// ✎ DEMO DATA — in production local admins / the event team post these entries
// from the admin app after each session (village, class, topic, volunteers, children).
export interface TeachingSession {
  id: string;
  village: string;
  school: string;
  subject: string;
  topic: string;
  volunteers: number;
  children: number;
  time: string;
  status: 'DONE' | 'IN_PROGRESS' | 'NEXT';
}

export const TODAY_TEACHING_LOG: TeachingSession[] = [
  { id: 't1', village: 'Sundarpada', school: 'Govt. Primary School', subject: 'Maths', topic: 'Fractions with paper folding', volunteers: 5, children: 32, time: '10:00 AM', status: 'DONE' },
  { id: 't2', village: 'Khandagiri basti', school: 'Community centre', subject: 'English', topic: 'Reading circle — picture stories', volunteers: 4, children: 21, time: '11:00 AM', status: 'DONE' },
  { id: 't3', village: 'Tankapani', school: 'UP School', subject: 'Science', topic: 'Why plants need sunlight (experiment)', volunteers: 5, children: 27, time: '12:00 PM', status: 'IN_PROGRESS' },
  { id: 't4', village: 'Jatni', school: 'Govt. High School', subject: 'Digital skills', topic: 'Typing & safe internet basics', volunteers: 4, children: 18, time: '3:00 PM', status: 'NEXT' },
];
