// SOA JAAGO — demo stand-ins for empty public lists.
//
// The backend starts empty. So that no section of the public site is ever a blank hole, every
// public list that comes back EMPTY is shown as: a few clearly sample items (1 for most lists, 3 photos
// for the gallery), then white "Not Updated" boxes. As soon as an admin adds the first real row, the
// API returns it and the demo disappears by itself; nothing here is ever sent to the server.
//
// Switch the whole thing off with SHOW_DEMO_WHEN_EMPTY = false.
import { MISSIONS, LEGENDS, VOLUNTEER_GROWTH, type Mission, type SOSAlert } from '../data/mockData';
import { GALLERY_ITEMS } from '../data/galleryData';
import { pillars as DEMO_PILLARS, initiatives as DEMO_INITIATIVES, type PillarDef, type InitiativeItem } from '../data/initiatives';

export const SHOW_DEMO_WHEN_EMPTY = true;

/** A white square with a dashed edge and "Not Updated": the picture for every placeholder box. */
export const NOT_UPDATED_IMAGE =
  'data:image/svg+xml;utf8,' +
  encodeURIComponent(
    "<svg xmlns='http://www.w3.org/2000/svg' width='600' height='600' viewBox='0 0 600 600'>" +
      "<rect width='600' height='600' fill='#ffffff'/>" +
      "<rect x='14' y='14' width='572' height='572' rx='30' fill='#fbfcfe' stroke='#d6deeb' stroke-width='4' stroke-dasharray='16 12'/>" +
      "<circle cx='300' cy='250' r='34' fill='none' stroke='#c3cede' stroke-width='6'/>" +
      "<path d='M300 232v22M300 266v2' stroke='#c3cede' stroke-width='7' stroke-linecap='round'/>" +
      "<text x='300' y='345' text-anchor='middle' font-family='Inter,Segoe UI,Arial,sans-serif' font-size='38' font-weight='700' fill='#94a3b8'>Not Updated</text>" +
      "</svg>",
  );

export const NOT_UPDATED = 'Not Updated';
const PLACEHOLDER_NOTE = 'This space fills in once the JAAGO team publishes it.';

/** True for a row this module invented (demo or placeholder): components may style or disable it. */
export const isPlaceholder = (row: { id?: string } | null | undefined) => Boolean(row?.id?.startsWith('placeholder-'));
export const isDemo = (row: { id?: string } | null | undefined) => Boolean(row?.id?.startsWith('demo-'));

/** `demo` rows first, then `total - demo.length` placeholder rows made by `blank(i)`. */
function fill<T>(demo: T[], total: number, blank: (i: number) => T): T[] {
  return [...demo, ...Array.from({ length: Math.max(0, total - demo.length) }, (_, i) => blank(i))];
}

export function demoMissions(): Mission[] {
  const demo = { ...MISSIONS[0], id: 'demo-mission-1', title: `${MISSIONS[0].title} (sample)` };
  return fill<Mission>([demo], 3, (i) => ({
    id: `placeholder-mission-${i}`,
    title: NOT_UPDATED,
    description: PLACEHOLDER_NOTE,
    status: 'Upcoming' as Mission['status'],
    image: NOT_UPDATED_IMAGE,
    pillar: '—',
    location: '—',
    startDate: '',
    endDate: '',
    volunteers: { current: 0, total: 0 },
    score: 0,
  }));
}

export interface DemoPhoto {
  id: string;
  image: string;
  title: string;
  category: string;
  description: string;
  placement: 'both';
}
/** Gallery: three sample photos, then "Not Updated" squares, enough to fill the 3D dome. */
export function demoGallery(total = 24): DemoPhoto[] {
  const demo = GALLERY_ITEMS.slice(0, 3).map((g, i) => ({
    id: `demo-photo-${i}`, image: g.image, title: g.title, category: g.category, description: g.description, placement: 'both' as const,
  }));
  return fill<DemoPhoto>(demo, total, (i) => ({
    id: `placeholder-photo-${i}`, image: NOT_UPDATED_IMAGE, title: NOT_UPDATED, category: '—', description: PLACEHOLDER_NOTE, placement: 'both',
  }));
}

export interface DemoLegend {
  id: string;
  name: string;
  org: string;
  avatar: string;
  score: number;
  hours: number;
  missions: number;
  quote: string;
  deptBadge?: string;
  cohort?: string;
}
export function demoLegends(): DemoLegend[] {
  const demo = { ...LEGENDS[0], id: 'demo-legend-1' };
  return fill<DemoLegend>([demo], 4, (i) => ({
    id: `placeholder-legend-${i}`, name: NOT_UPDATED, org: '—', avatar: NOT_UPDATED_IMAGE, score: 0, hours: 0, missions: 0, quote: '',
  }));
}

export interface DemoPledge {
  id: string;
  name: string;
  role: string;
  avatar: string;
  date: string;
  relativeTime: string;
  category: string;
  categoryEmoji: string;
  pledge: string;
  initialLikes: number;
  likes: number;
}
export function demoPledges(): DemoPledge[] {
  const demo: DemoPledge = {
    id: 'demo-pledge-1',
    name: 'Priya Sahu',
    role: 'Student, ITER CSE (sample)',
    avatar: 'https://images.unsplash.com/photo-1438761681033-6461ffad8d80?w=120&h=120&fit=crop&crop=face',
    date: '',
    relativeTime: 'sample pledge',
    category: 'Community Teaching',
    categoryEmoji: '📚',
    pledge: 'I pledge to volunteer 2 hours every weekend teaching foundational math to children in Sundarpada.',
    initialLikes: 24,
    likes: 24,
  };
  return fill<DemoPledge>([demo], 3, (i) => ({
    id: `placeholder-pledge-${i}`, name: NOT_UPDATED, role: '—', avatar: NOT_UPDATED_IMAGE, date: '', relativeTime: '',
    category: NOT_UPDATED, categoryEmoji: '📝', pledge: PLACEHOLDER_NOTE, initialLikes: 0, likes: 0,
  }));
}

/** JAAGO in Action: the six pillars are fixed; the map shows ONE sample location, so one pillar card has a sample
 *  and the other five read "Not Updated" (JaagoInAction.tsx). */
export const demoPillars = (): PillarDef[] => DEMO_PILLARS;
export const demoInitiatives = (): InitiativeItem[] => DEMO_INITIATIVES.slice(0, 1).map((x) => ({ ...x, id: `demo-${x.id}`, title: `${x.title} (sample)` }));

export const demoGrowth = () => VOLUNTEER_GROWTH.map((g) => ({ ...g, period: g.month }));

/** When no SOS is active the strip shows a calm "what's on" message; this sample makes the SOS look visible meanwhile. */
export const DEMO_SOS: SOSAlert = {
  id: '',
  active: true,
  type: 'Sample alert',
  message: 'Sample SOS · urgent alerts like "Blood O- needed at SUM Hospital" appear here',
  location: 'Bhubaneswar',
  respondedCount: 0,
};

/** Live-impact numbers: the first card shows a sample figure; the rest read "Not Updated". */
export const DEMO_STAT_KEYS = ['peopleReached'] as const;
