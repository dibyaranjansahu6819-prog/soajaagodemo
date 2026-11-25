'use client';
// Field logistics from the API: the field call for each event, the Live Wire feed and squad briefs.
import { apiGet } from '../lib/api';
import { useApi } from '../lib/useApi';
import type { EventDispatch, MissionBrief, WireItem } from './fieldData';

/** { [eventId]: { tag, verb, note } } */
export function useEventDispatch(enabled = true) {
  const s = useApi<{ dispatch: Record<string, EventDispatch> }>(enabled ? 'member/event-dispatch' : null, () => apiGet('member/event-dispatch/'));
  return { data: s.data?.dispatch ?? {}, loading: s.loading };
}

export function useLiveWire(enabled = true) {
  const s = useApi<{ items: WireItem[] }>(enabled ? 'member/live-wire' : null, () => apiGet('member/live-wire/'));
  return { data: s.data?.items ?? [], loading: s.loading };
}

/** The brief of a mission the member has joined (404 for everyone else → null). */
export function useMissionBrief(missionId: string | number | null) {
  const s = useApi<MissionBrief>(missionId !== null ? `member/mission-brief:${missionId}` : null, () => apiGet(`member/mission-briefs/${missionId}/`));
  return { data: s.error ? null : s.data, loading: s.loading };
}
