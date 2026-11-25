'use client';
// SOA JAAGO — the member's Learn & Act progress, kept on the server (GET/PUT member/learning/).
//
// A tiny store with a synchronous API, so the existing Learn tab can keep reading values while they come
// from the backend. Reads come from memory (filled by `loadLearning()`); writes update memory at once and
// are saved to the server in one debounced PUT that sends only the keys that changed, with the version we
// last read (a 409 means another device saved first: we reload and apply our change on top, once).
//
// Streaks of the four games and the "done today" ticks are worked out by the server from its own
// game completions (POST game-complete/), never from what the browser says.
import { useSyncExternalStore } from 'react';
import { apiGet, apiPost, apiPut, ApiError } from '../lib/api';

export interface LearningData {
  sprintBest: number;
  skillBitesRead: string[];
  manualsRead: string[];
  manualsTime: Record<string, number>;
  learningPaths: Record<string, number[]>;
  matrix: { cleared: number[]; points: number; daily: Record<string, number[]>; bestTime: Record<string, number> };
  streaks: Record<string, string[]>;
  plays: { date: string | null; plays: Record<string, number> };
}

export const EMPTY_LEARNING: LearningData = {
  sprintBest: 0,
  skillBitesRead: [],
  manualsRead: [],
  manualsTime: {},
  learningPaths: {},
  matrix: { cleared: [], points: 0, daily: {}, bestTime: {} },
  streaks: {},
  plays: { date: null, plays: {} },
};

interface Snapshot {
  data: LearningData;
  version: number;
  /** games counted for today, from the server */
  todayGames: string[];
  loaded: boolean;
}

interface LearningResponse {
  data: Partial<LearningData>;
  version: number;
  streakLengths: Record<string, number>;
  todayGames: string[];
}

let snap: Snapshot = { data: EMPTY_LEARNING, version: 0, todayGames: [], loaded: false };
const subs = new Set<() => void>();
const emit = () => subs.forEach((f) => f());
const set = (next: Partial<Snapshot>) => {
  snap = { ...snap, ...next };
  emit();
};

export const todayKey = () => new Date().toLocaleDateString('en-CA');

function fromResponse(r: LearningResponse): Pick<Snapshot, 'data' | 'version' | 'todayGames'> {
  return { data: { ...EMPTY_LEARNING, ...r.data } as LearningData, version: r.version, todayGames: r.todayGames ?? [] };
}

export function getLearning(): Snapshot {
  return snap;
}

export function useLearning(): Snapshot {
  return useSyncExternalStore(
    (cb) => {
      subs.add(cb);
      return () => subs.delete(cb);
    },
    () => snap,
    () => snap,
  );
}

let loading: Promise<void> | null = null;
/** Load (or reload) the progress from the server. */
export function loadLearning(): Promise<void> {
  if (loading) return loading;
  loading = apiGet<LearningResponse>('member/learning/')
    .then((r) => {
      // keep unsaved local changes on top of what the server sent
      const merged = fromResponse(r);
      set({ ...merged, data: { ...merged.data, ...pending }, loaded: true });
    })
    .catch(() => set({ loaded: true }))
    .finally(() => {
      loading = null;
    });
  return loading;
}

export function resetLearning() {
  pending = {};
  window.clearTimeout(timer);
  snap = { data: EMPTY_LEARNING, version: 0, todayGames: [], loaded: false };
  emit();
}

let pending: Partial<LearningData> = {};
let timer = 0;
let saving = false;

async function flush(retry = true) {
  if (saving) {
    timer = window.setTimeout(() => void flush(retry), 400);
    return;
  }
  if (!Object.keys(pending).length) return;
  const sending = pending;
  pending = {};
  saving = true;
  try {
    const r = await apiPut<LearningResponse>('member/learning/', { data: sending, version: snap.version });
    const merged = fromResponse(r);
    set({ ...merged, data: { ...merged.data, ...pending } });
  } catch (e) {
    pending = { ...sending, ...pending };
    if (e instanceof ApiError && e.status === 409 && retry) {
      saving = false;
      await loadLearning(); // another device saved first: take its version, keep our change on top
      return flush(false);
    }
    // any other failure: keep the change in memory and try again with the next edit
  } finally {
    saving = false;
  }
}

/** Change some progress keys. They replace the same keys on the server (keys you leave out stay). */
export function patchLearning(patch: Partial<LearningData>) {
  pending = { ...pending, ...patch };
  set({ data: { ...snap.data, ...patch } });
  window.clearTimeout(timer);
  timer = window.setTimeout(() => void flush(), 600);
}

// ---------------------------------------------------------------- games

export const GAME_SPOTS = ['quiz', 'riddle', 'sprint', 'memory'] as const;
export type GameSpot = (typeof GAME_SPOTS)[number];

/**
 * Tell the server a game was finished. The first finish of a game each day counts (10 points on the
 * leaderboard); replays count nothing. Returns whether it counted.
 */
export async function completeGame(game: GameSpot): Promise<boolean> {
  try {
    const r = await apiPost<{ counted: boolean; points: number; todayGames: string[] }>('game-complete/', { game });
    const today = todayKey();
    const days = snap.data.streaks[game] ?? [];
    set({
      todayGames: r.todayGames ?? snap.todayGames,
      data: { ...snap.data, streaks: { ...snap.data.streaks, [game]: days.includes(today) ? days : [today, ...days] } },
    });
    return r.counted;
  } catch {
    return false;
  }
}
