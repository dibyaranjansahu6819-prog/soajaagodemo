'use client';
// SOA JAAGO — public content hooks (no login). Each hook reads one public endpoint and returns
// `{ data, loading, error }`; lists default to [] so components render empty states instead of crashing.
import { publicGet, rowsOf, mediaUrl, type Page } from './api';
import { useApi, type ApiState } from './useApi';
import { GLOBAL_STATS, type EventItem, type Mission, type SOSAlert, type Legend } from '../data/mockData';
import type { JaagoVideo } from '../data/videoLibrary';
import type { PillarDef, InitiativeItem } from '../data/initiatives';
import {
  SHOW_DEMO_WHEN_EMPTY, DEMO_SOS, NOT_UPDATED, demoMissions, demoGallery, demoLegends, demoPledges, demoPillars, demoInitiatives, demoGrowth,
} from './demoContent';

export interface ListState<T> {
  data: T[];
  loading: boolean;
  error: string | null;
  reload: () => void;
}

function list<T>(s: ApiState<T[] | Page<T>>, map?: (row: T) => T, demo?: () => T[]): ListState<T> {
  const rows = rowsOf(s.data);
  // Empty once loaded (or the API is unreachable): show the sample + "Not Updated" boxes instead of a blank section.
  if (demo && SHOW_DEMO_WHEN_EMPTY && !s.loading && rows.length === 0) {
    return { data: demo(), loading: false, error: s.error, reload: s.reload };
  }
  return { data: map ? rows.map(map) : rows, loading: s.loading, error: s.error, reload: s.reload };
}

// An event, mission, photo or person saved without a picture gets a default one, so no <img> is ever given an empty src.
const NO_IMAGE = '/images/header.png';
const NO_AVATAR = '/images/jaago-logo.png';
const withImage = <T extends { image?: string }>(r: T): T => ({ ...r, image: r.image ? mediaUrl(r.image) : NO_IMAGE });
const withAvatar = <T extends { avatar?: string }>(r: T): T => ({ ...r, avatar: r.avatar ? mediaUrl(r.avatar) : NO_AVATAR });

export const useEvents = () =>
  list(useApi<Page<EventItem>>('public/events', () => publicGet('public/events/', { pageSize: 100 })), withImage);

export const useMissions = () => list(useApi<Mission[]>('public/missions', () => publicGet('public/missions/')), withImage, demoMissions);

const SHOW_DEMO_SOS = false;

export function useSOS(): ApiState<SOSAlert> & { demo: boolean } {
  const s = useApi<SOSAlert>('public/sos', () => publicGet('public/sos/'));
  const live = Boolean(s.data?.active && s.data.message?.trim());
  // No live SOS: the strip shows its ACTIVITIES version (SOSMarquee.tsx). The sample alert stays available as
  // DEMO_SOS but is no longer shown, so visitors never see an emergency that isn't real.
  if (SHOW_DEMO_SOS && SHOW_DEMO_WHEN_EMPTY && !s.loading && !live) return { ...s, data: DEMO_SOS, demo: true };
  return { ...s, demo: false };
}

export interface SiteStats {
  peopleReached: number;
  treesPlanted: number;
  activeVolunteers: number;
  missionsCompleted: number;
  donors: number;
  totalMembers: number;
  activeMissions: number;
  eventsConducted: number;
  volunteerHoursLogged: number;
  itemsDonated: number;
  healthCamps: number;
  villagesCovered: number;
  pledgesTaken: number;
  [key: string]: number;
}

export const EMPTY_STATS: SiteStats = {
  peopleReached: 0, treesPlanted: 0, activeVolunteers: 0, missionsCompleted: 0, donors: 0, totalMembers: 0,
  activeMissions: 0, eventsConducted: 0, volunteerHoursLogged: 0, itemsDonated: 0, healthCamps: 0,
  villagesCovered: 0, pledgesTaken: 0,
};

export function useStats(): { data: SiteStats; loading: boolean; empty: boolean } {
  const s = useApi<Record<string, number>>('public/stats', () => publicGet('public/stats/'));
  const data = { ...EMPTY_STATS, ...(s.data ?? {}) };
  // No figure saved yet (every number 0): components show one sample figure and "Not Updated" for the rest.
  const empty = SHOW_DEMO_WHEN_EMPTY && !s.loading && Object.values(data).every((v) => !v);
  return { data, loading: s.loading, empty };
}

/**
 * One figure as display text. With no figures saved yet (`empty`), the figure marked `sample` shows the demo
 * number and every other one reads "Not Updated", so nothing shows a bare 0.
 */
export function statText(
  st: SiteStats, empty: boolean, key: keyof SiteStats, opts: { sample?: boolean; fmt?: (n: number) => string } = {},
): string {
  const fmt = opts.fmt ?? ((n: number) => n.toLocaleString('en-IN'));
  if (!empty) return fmt(st[key]);
  return opts.sample ? fmt((GLOBAL_STATS as Record<string, number>)[key as string] ?? 0) : NOT_UPDATED;
}

export interface GalleryPhoto {
  id?: string;
  image: string;
  title: string;
  category: string;
  pillar?: string;
  description: string;
  event?: string;
  year?: number;
  /** where the admin chose to show it: both | dome (landing page) | page (/gallery) */
  placement?: 'both' | 'dome' | 'page';
}

export const useGallery = () =>
  list(useApi<Page<GalleryPhoto>>('public/gallery', () => publicGet('public/gallery/', { pageSize: 100 })), withImage, demoGallery);

/** A person in "Meet Our Team" (About page). `group` is the group name the admin typed; `photo` is '' when none was uploaded. */
export interface TeamPerson {
  id: string;
  name: string;
  role: string;
  group: string;
  photo: string;
}
export const useTeam = () =>
  list(useApi<TeamPerson[]>('public/team', () => publicGet('public/team/')), (p) => ({ ...p, photo: p.photo ? mediaUrl(p.photo) : '' }));

export const useVideos = () => list(useApi<JaagoVideo[]>('public/videos', () => publicGet('public/videos/')));

export interface PublicLegend extends Legend {
  deptBadge?: string;
  cohort?: string;
}
export const useLegends = (year?: string) =>
  list(useApi<PublicLegend[]>(`public/legends:${year ?? ''}`, () => publicGet('public/legends/', { year })), withAvatar, demoLegends);

export interface PublicPledge {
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
export const usePledges = (reloadKey = 0) =>
  list(useApi<PublicPledge[]>(`public/pledges:${reloadKey}`, () => publicGet('public/pledges/')), withAvatar, demoPledges);

export const usePillars = () => list(useApi<PillarDef[]>('public/pillars', () => publicGet('public/pillars/')), undefined, demoPillars);
export const useInitiatives = () =>
  list(useApi<InitiativeItem[]>('public/initiatives', () => publicGet('public/initiatives/')), undefined, demoInitiatives);

export interface MapMarker {
  id?: string;
  lat: number;
  lng: number;
  type: string;
  title: string;
  details: string;
}
export const useMapMarkers = () => list(useApi<MapMarker[]>('public/map-markers', () => publicGet('public/map-markers/')));

export interface GrowthPoint {
  period: string;
  month: string;
  totalMembers: number;
  activeVolunteers: number;
  missions: number;
}
export const useGrowth = () => list(useApi<GrowthPoint[]>('public/growth', () => publicGet('public/growth/')), undefined, demoGrowth);

export interface SiteSection<T = unknown> {
  data: T;
  placeholder: boolean;
}
/** About / Why-JAAGO copy: `{ sectionKey: { data, placeholder } }`. */
export const useSiteContent = () => useApi<Record<string, SiteSection>>('public/site-content', () => publicGet('public/site-content/'));

export interface TeachingSessionRow {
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
export interface TeachingLog {
  date: string;
  sessions: TeachingSessionRow[];
  children: number;
  volunteers: number;
}
export const useTeachingLog = (eventId: string | null) =>
  useApi<TeachingLog>(eventId ? `public/teaching-log:${eventId}` : null, () => publicGet('public/teaching-log/', { event: eventId ?? '' }));

/** One About / Why-JAAGO section: the saved copy from the API, or `fallback` until an admin has saved it. */
export function useSiteSection<T>(key: string, fallback: T): T {
  const s = useSiteContent();
  const row = s.data?.[key];
  if (!row) return fallback;
  if (row.data && typeof row.data === 'object' && !Array.isArray(row.data)) return { ...(row.data as object), placeholder: row.placeholder } as T;
  return row.data as T;
}
