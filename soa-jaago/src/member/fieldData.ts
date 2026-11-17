// Field logistics for the member dashboard: squad briefings for missions, dispatch notes for events
// and the Live Wire feed.
// ✎ SAMPLE CONTENT for the demo — coordinators must replace every meeting point, time, lead and
//   feed item with the real details of each drive before launch. Leads are described by role, not
//   by name, and no phone numbers are shown.

export type FieldRole = 'ground' | 'media' | 'firstaid' | 'logistics';
export const FIELD_ROLES: Record<FieldRole, { emoji: string; label: string; hint: string }> = {
  ground: { emoji: '🌱', label: 'Ground Force', hint: 'Digging, planting, teaching, distributing' },
  media: { emoji: '📸', label: 'Chronicler', hint: 'Photo & video stories for the community' },
  firstaid: { emoji: '🩺', label: 'First-Aid', hint: 'Carry the kit, keep everyone hydrated' },
  logistics: { emoji: '🚌', label: 'Logistics', hint: 'Attendance QR scans and headcounts' },
};

export interface MissionBrief {
  objective: string;
  meetup: string;
  time: string;
  gear: string;
  bring: string;
  lead: string;
  mix: string;
  route: string[];
  safety: string[];
  ready: { label: string; done: boolean }[];
}

export const MISSION_BRIEFS: Record<string, MissionBrief> = {
  mi1: {
    objective: 'Run a 90-minute evening learning circle for basti children — maths games and Odia reading.',
    meetup: 'Khandagiri basti community hall',
    time: 'Mon–Fri, 5:00 PM',
    gear: 'Worksheets, slates, chalk and snacks provided',
    bring: 'Water bottle and a pen',
    lead: 'Lead: Education wing coordinator',
    mix: 'ITER · IMS · local volunteers',
    route: ['ITER Campus 1', 'Khandagiri Square', 'Basti hall'],
    safety: ['Stay in pairs; never alone with a child', 'Leave by 7 PM with your squad', 'Report any concern to the lead'],
    ready: [
      { label: 'Lesson kits packed', done: true },
      { label: 'Hall booked', done: true },
    ],
  },
  mi2: {
    objective: 'Plant and fence native saplings before the noon heat.',
    meetup: 'ITER Campus 1 canteen',
    time: 'Sun, 6:00 AM · bus leaves 6:20',
    gear: 'Digging tools, saplings, gloves, first-aid box',
    bring: 'Water bottle + cap',
    lead: 'Lead: Green wing coordinator',
    mix: 'ITER · SUM · local volunteers',
    route: ['ITER Campus 1', 'Khandagiri', 'Lingraj Forest Belt'],
    safety: ['Closed shoes only', 'Drink water every 30 minutes', 'Tools stay with the tool lead after use'],
    ready: [
      { label: 'Saplings arranged', done: true },
      { label: 'Bus booked', done: true },
    ],
  },
  mi3: {
    objective: 'Run registration, BP and sugar-check desks at a rural health camp.',
    meetup: 'SUM Hospital main gate',
    time: 'Sat, 8:00 AM · van leaves 8:15',
    gear: 'BP monitors, glucometers and forms provided',
    bring: 'College ID + water bottle',
    lead: 'Lead: Health wing coordinator',
    mix: 'SUM Nursing · ITER · local volunteers',
    route: ['SUM Hospital', 'Patrapada', 'Tankapani village'],
    safety: ['Only trained volunteers handle medical checks', 'Gloves and masks at the desks', 'Patient details stay private'],
    ready: [
      { label: 'Medical kits checked', done: true },
      { label: 'Van confirmed', done: false },
    ],
  },
};

export interface EventDispatch {
  tag: string;
  verb: string;
  note: string;
}

export const EVENT_DISPATCH: Record<string, EventDispatch> = {
  e0: { tag: 'Teaching drive', verb: 'Join the class', note: '📚 Kits ready at the ITER volunteer desk · van leaves 9:15 AM' },
  e1: { tag: 'Blood desk', verb: 'Standby as donor', note: '🩸 Desk open till 5 PM · run with SUM nursing volunteers' },
  e2: { tag: 'Green drive', verb: 'Board the bus', note: '🌱 Bus departs ITER Campus 1 at 6:30 AM · tools provided' },
  e4: { tag: 'Campus rally', verb: 'Join the squad', note: '🎭 Street play by the campus drama club · walk starts 4:15 PM' },
  e5: { tag: 'Poster studio', verb: 'Grab an easel', note: '🎨 Chart paper and colours provided · bring your ideas' },
};
export const DEFAULT_DISPATCH: EventDispatch = { tag: 'Field call', verb: 'Join in', note: '📍 Details shared with your squad after you join' };

export interface WireItem {
  id: string;
  kind: 'win' | 'field' | 'notice';
  when: string;
  place: string;
  text: string;
}

/** The Live Wire — what's happening on the ground right now. */
export const LIVE_WIRE: WireItem[] = [
  { id: 'w1', kind: 'win', when: '20 mins ago', place: 'SUM Hospital', text: 'Two O-negative donors from ITER answered this morning’s SOS within the hour.' },
  { id: 'w2', kind: 'field', when: 'Yesterday', place: 'Khandagiri basti', text: 'The evening maths circle ran full — three new tutors joined the squad.' },
  { id: 'w3', kind: 'field', when: '2 days ago', place: 'Lingraj Forest Belt', text: 'Saplings from last Sunday’s drive are all standing after the first rain.' },
  { id: 'w4', kind: 'win', when: 'This week', place: 'Campus', text: 'The poster studio is collecting entries for the anti-addiction rally.' },
];
