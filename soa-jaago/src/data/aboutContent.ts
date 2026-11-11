// SOA JAAGO — content for /about (Our Story) and /why-jaago (Why JAAGO?)
//
// ✎ EDITABLE PLACEHOLDERS
// Anything with `placeholder: true` is NOT verified information. It renders with a
// visible "Placeholder" tag on the site until you replace it with real content and
// set `placeholder: false`. Do not publish placeholder history, team members,
// partners, dates or statistics as fact.

export interface Editable {
  placeholder?: boolean;
}

/* ───────────── Our Story (/about) ───────────── */

/** Verified copy carried over from the previous About page. */
export const WHO_WE_ARE = [
  'SOA JAAGO is a student-led initiative rooted in the philosophy of community service and social transformation. Through our 8 pillars of action, we empower individuals — students, locals, and professionals — to create measurable impact in education, health, environment, and social development across Odisha and beyond.',
  'We believe that small, consistent acts of service can transform communities. JAAGO (meaning "Awaken") inspires people to rise, act, and create lasting change — one mission at a time.',
];

export const ORIGIN_STORY: Editable & { paragraphs: string[] } = {
  placeholder: true,
  paragraphs: [
    'How and when did SOA JAAGO begin? Write the founding story here — who started it, what moment sparked it, and what the first activity was.',
    'Describe how the initiative grew from its first activity to the community it is today.',
  ],
};

export interface Milestone extends Editable {
  year: string;
  title: string;
  text: string;
}

export const MILESTONES: Milestone[] = [
  { placeholder: true, year: 'Year', title: 'Where it began', text: 'First initiative / founding moment.' },
  { placeholder: true, year: 'Year', title: 'First field mission', text: 'Describe the first organised mission.' },
  { placeholder: true, year: 'Year', title: 'Growing the pillars', text: 'When the eight pillars took shape.' },
  { placeholder: true, year: 'Year', title: 'A milestone achievement', text: 'Recognition, reach or a landmark event.' },
  { placeholder: true, year: 'Year', title: 'Going digital', text: 'Launch of the soajaago.com platform.' },
];

export interface TeamGroup extends Editable {
  group: string;
  description: string;
  members: { name: string; role: string; photo?: string }[];
}

// Role groups follow the platform's structure (faculty advisors, core committee,
// media & event team, volunteers). Names and photos are placeholders.
export const TEAM: TeamGroup[] = [
  {
    placeholder: true,
    group: 'Leadership & Faculty Advisors',
    description: 'Faculty who guide JAAGO’s direction.',
    members: [
      { name: 'Name', role: 'Faculty Advisor' },
      { name: 'Name', role: 'Faculty Advisor' },
    ],
  },
  {
    placeholder: true,
    group: 'Core Committee',
    description: 'Student leads who plan missions and approve content.',
    members: [
      { name: 'Name', role: 'Coordinator' },
      { name: 'Name', role: 'Coordinator' },
      { name: 'Name', role: 'Coordinator' },
    ],
  },
  {
    placeholder: true,
    group: 'Media & Event Team',
    description: 'Posters, photography and on-ground event management.',
    members: [
      { name: 'Name', role: 'Media Lead' },
      { name: 'Name', role: 'Event Manager' },
    ],
  },
];

export interface Partner extends Editable {
  name: string;
  type: string;
  logo?: string;
}

export const PARTNERS: Partner[] = [
  { placeholder: true, name: 'Partner institution', type: 'Institution' },
  { placeholder: true, name: 'Partner NGO', type: 'NGO' },
  { placeholder: true, name: 'Hospital / health partner', type: 'Health' },
  { placeholder: true, name: 'Community organisation', type: 'Community' },
];

/** Contact details carried over from the previous About page — please verify. */
export const CONTACT = {
  address: 'SOA JAAGO, KIIT University Patia, Bhubaneswar, Odisha 751024',
  email: 'jaago@soa.ac.in',
  phone: '+91 674 272 5113',
};

/** Short descriptions for the eight pillars (same order as EIGHT_PILLARS). */
export const PILLAR_INFO = [
  { emoji: '🧘', desc: 'Personal growth through service and mindfulness', color: '#2563eb' },
  { emoji: '🏘️', desc: 'Building stronger rural communities', color: '#f97316' },
  { emoji: '📚', desc: 'Quality education for all', color: '#22c55e' },
  { emoji: '🌳', desc: 'Protecting our planet', color: '#8b5cf6' },
  { emoji: '🩺', desc: 'Healthcare access for everyone', color: '#ef4444' },
  { emoji: '🚫', desc: 'Freedom from substance abuse', color: '#06b6d4' },
  { emoji: '⚖️', desc: 'Fighting social injustice and superstitions', color: '#ec4899' },
  { emoji: '💪', desc: 'Gender equality and empowerment', color: '#eab308' },
];

/* ───────────── Why JAAGO? (/why-jaago) ───────────── */

/**
 * ✎ PLACEHOLDER: drop a real JAAGO field video at public/videos/why-jaago-hero.mp4
 * (muted, ~10–20 s loop, ≤ 8 MB). Until then the hero shows the poster photo
 * with a slow cinematic zoom.
 */
export const WHY_HERO_VIDEO = '/videos/why-jaago-hero.mp4';

// Qualitative descriptions of the challenges each pillar addresses — no statistics.
export const REALITIES = [
  { pillar: 'Education', title: 'Talent without a classroom', text: 'Too many children grow up curious and capable, but without a teacher, a book or a quiet place to learn.' },
  { pillar: 'Health', title: 'Care that is too far away', text: 'In many villages, a check-up, a test or basic awareness is a long journey away — so it is postponed until it is urgent.' },
  { pillar: 'Deliverance from Addiction', title: 'Habits that hollow out homes', text: 'Tobacco and alcohol quietly drain families of health, money and peace.' },
  { pillar: 'Eradication of Evil Customs', title: 'Customs that still hurt', text: 'Old practices like dowry and superstition continue to limit lives, especially women’s.' },
  { pillar: 'Environment', title: 'A city that needs its green back', text: 'Trees, clean streets and clean water are shared needs that no one person can fix alone.' },
  { pillar: 'Women Empowerment', title: 'Voices that deserve a platform', text: 'Women and girls need safety, dignity and opportunity — and conversations that are too often avoided.' },
];

export const PRINCIPLES = [
  { name: 'Compassion', text: 'We start with people, not projects. Every mission begins by listening.' },
  { name: 'Inclusion', text: 'Students, locals, faculty and NGOs — everyone has a place and a role.' },
  { name: 'Responsibility', text: 'We show up, follow through, and look after what we start.' },
  { name: 'Transparency', text: 'Verified hours, open records and honest reporting of what worked and what didn’t.' },
  { name: 'Action', text: 'Ideas matter when they reach the ground. JAAGO is built to move.' },
];

// Mirrors how the platform actually works (Jaago Voices → missions → QR-verified attendance → gallery).
export const APPROACH = [
  { step: 'Listen', text: 'Ideas and needs surface in Jaago Voices — pitched, debated and upvoted by the community.' },
  { step: 'Plan', text: 'The core committee turns strong ideas into missions with a place, a date and a goal.' },
  { step: 'Act', text: 'Volunteers join missions on the ground across the eight pillars.' },
  { step: 'Verify', text: 'Attendance is scanned by QR on site, so every hour of service is real and recorded.' },
  { step: 'Share', text: 'Photos, stories and outcomes return to the community — and inspire the next idea.' },
];

export const ENVISION = [
  'Every student has done at least one thing that changed someone’s day.',
  'Villages near our campuses know JAAGO by name — and call on it.',
  'Service is not an event on a calendar, but a habit of a generation.',
  'Good ideas never die in a group chat; they become missions.',
];
