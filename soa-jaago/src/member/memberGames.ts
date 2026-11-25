// SOA JAAGO — member dashboard content: daily quiz, math sprint, tiers, activity.
import { Sprout, Star, Flame, Target, GraduationCap, Gem, Crown } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { BADGE_TIERS } from '../data/mockData';
import { GAME_SPOTS, getLearning, patchLearning } from './learningStore';

const CLIENT_SPOTS = ['learn', 'library', 'act'] as const;

export const TIER_ICONS: Record<string, LucideIcon> = {
  Seedling: Sprout,
  Awakened: Star,
  Active: Flame,
  Contributor: Target,
  Mentor: GraduationCap,
  'JAAGO Gem': Gem,
  Legend: Crown,
};

export const TIER_COLORS: Record<string, string> = {
  Seedling: '#16a34a',
  Awakened: '#eab308',
  Active: '#f97316',
  Contributor: '#2563eb',
  Mentor: '#7c3aed',
  'JAAGO Gem': '#0891b2',
  Legend: '#ca8a04',
};

export function tierInfo(score: number) {
  let idx = 0;
  BADGE_TIERS.forEach((t, i) => {
    if (score >= t.minPoints) idx = i;
  });
  const current = BADGE_TIERS[idx];
  const next = BADGE_TIERS[idx + 1];
  const pct = next ? Math.round(((score - current.minPoints) / (next.minPoints - current.minPoints)) * 100) : 100;
  return { current, next, pct, toNext: next ? next.minPoints - score : 0 };
}

export interface QuizQuestion {
  q: string;
  options: string[];
  answer: number;
  why: string;
}


export interface SprintQ {
  text: string;
  answer: number;
}

/** Adaptive arithmetic question; level grows with the streak. */
export function makeSprintQuestion(level: number): SprintQ {
  const r = (a: number, b: number) => a + Math.floor(Math.random() * (b - a + 1));
  const kind = r(0, level < 3 ? 1 : level < 6 ? 2 : 3);
  const max = 10 + level * 6;
  if (kind === 0) {
    const a = r(2, max);
    const b = r(2, max);
    return { text: `${a} + ${b}`, answer: a + b };
  }
  if (kind === 1) {
    const a = r(5, max);
    const b = r(1, a);
    return { text: `${a} − ${b}`, answer: a - b };
  }
  if (kind === 2) {
    const a = r(2, 6 + level);
    const b = r(2, 12);
    return { text: `${a} × ${b}`, answer: a * b };
  }
  const b = r(2, 12);
  const ans = r(2, 6 + level);
  return { text: `${b * ans} ÷ ${b}`, answer: ans };
}

/** Local calendar day (e.g. IST) so daily games reset at the member's midnight, not UTC's. */
export const todayKey = () => new Date().toLocaleDateString('en-CA');

/** Per-day "done" flags (quiz, riddle, sprint, memory from the server; learn, library, act from the member's streaks). */
export function readDaily(): Record<string, boolean> {
  const { data, todayGames } = getLearning();
  const today = todayKey();
  const done: Record<string, boolean> = {};
  GAME_SPOTS.forEach((g) => (done[g] = todayGames.includes(g)));
  CLIENT_SPOTS.forEach((k) => (done[k] = (data.streaks[k] ?? []).includes(today)));
  return done;
}

/** Kept for callers that tick a tile: the game ticks come from the server, so this only returns the current flags. */
export function markDaily(_key: string) {
  return readDaily();
}

/** Rule-based games (Memory Matrix levels, Math Sprint runs) are limited to this many per day. */
export const DAILY_GAME_LIMIT = 2;

/** How many plays of a game the member has used today (resets at local midnight). */
export function playsToday(game: string): number {
  const { plays } = getLearning().data;
  return plays.date === todayKey() ? Number(plays.plays?.[game]) || 0 : 0;
}

/** Records one play of a game today and returns the new count. */
export function addPlayToday(game: string): number {
  const { plays } = getLearning().data;
  const same = plays.date === todayKey();
  const next = { ...(same ? plays.plays : {}) };
  next[game] = (next[game] || 0) + 1;
  patchLearning({ plays: { date: todayKey(), plays: next } });
  return next[game];
}

export const INTERESTS = ['Teaching', 'Health camps', 'Plantation', 'Blood donation', 'Women empowerment', 'De-addiction', 'Village development', 'Design & media', 'Event management', 'Fundraising (in-kind)'];

/* ── Riddle of the Day (served by learning/today/) ── */
export interface Riddle {
  q: string;
  answers: string[]; // accepted answers, lower-case
  hint: string;
  reveal: string; // the answer as shown, with a line tying it to JAAGO's work
}



export const normalizeAnswer = (s: string) => s.toLowerCase().replace(/[^a-z\s]/g, '').replace(/\s+/g, ' ').trim();

/* ── Streaks: consecutive days an activity was completed (per Learn & Act tile) ── */
const localDay = (d = new Date()) => d.toLocaleDateString('en-CA'); // YYYY-MM-DD in local time

export function readStreakDays(): Record<string, string[]> {
  return getLearning().data.streaks;
}

/** Mark today as done for a tile; returns the updated map. The four games are credited by the server instead. */
export function recordStreak(key: string): Record<string, string[]> {
  const all = { ...getLearning().data.streaks };
  const today = localDay();
  const days = all[key] ?? [];
  if (!days.includes(today)) {
    all[key] = [today, ...days].slice(0, 60);
    if ((CLIENT_SPOTS as readonly string[]).includes(key)) patchLearning({ streaks: { [key]: all[key] } as Record<string, string[]> });
  }
  return all;
}

/** Consecutive days ending today (or yesterday, so the streak survives until tonight). */
export function streakLength(days: string[] = []): number {
  const set = new Set(days);
  const d = new Date();
  if (!set.has(localDay(d))) d.setDate(d.getDate() - 1);
  let n = 0;
  while (set.has(localDay(d))) {
    n++;
    d.setDate(d.getDate() - 1);
  }
  return n;
}
