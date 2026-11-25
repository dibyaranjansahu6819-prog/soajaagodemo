// Field logistics for the member dashboard: squad briefings for missions, dispatch notes for events
// and the Live Wire feed.
// The briefs, dispatch notes and Live Wire come from the API (member/mission-briefs/, member/event-dispatch/, member/live-wire/).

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


export interface EventDispatch {
  tag: string;
  verb: string;
  note: string;
}

export const DEFAULT_DISPATCH: EventDispatch = { tag: 'Field call', verb: 'Join in', note: '📍 Details shared with your squad after you join' };

export interface WireItem {
  id: string;
  kind: 'win' | 'field' | 'notice';
  when: string;
  place: string;
  text: string;
}

