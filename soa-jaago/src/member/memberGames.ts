// SOA JAAGO — member dashboard content: daily quiz, math sprint, tiers, activity.
import { Sprout, Star, Flame, Target, GraduationCap, Gem, Crown } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { BADGE_TIERS } from '../data/mockData';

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

/** Daily civic quiz (5 questions, +15 JAAGO score for 4+ correct). */
export const DAILY_QUIZ: QuizQuestion[] = [
  { q: 'How many welfare pillars does JAAGO work across?', options: ['5', '6', '8', '10'], answer: 2, why: 'Self-Refinement, Village Development, Education, Environment, Health, De-Addiction, Evil Customs and Women Empowerment.' },
  { q: 'Which gas do trees absorb from the air to make food?', options: ['Oxygen', 'Carbon dioxide', 'Nitrogen', 'Hydrogen'], answer: 1, why: 'Plants take in CO₂ during photosynthesis and release oxygen.' },
  { q: 'World Environment Day is observed on…', options: ['22 April', '5 June', '16 September', '2 October'], answer: 1, why: 'The UN observes World Environment Day every year on 5 June.' },
  { q: 'Who can usually donate blood at a JAAGO camp?', options: ['Anyone above 12', 'Healthy adults aged 18–65', 'Only doctors', 'Only students'], answer: 1, why: 'Blood camps accept healthy adults roughly 18–65 who meet basic health checks.' },
  { q: 'What is the most useful first step before starting a village mission?', options: ['Post on social media', 'Listen to what the community needs', 'Buy supplies', 'Pick a date'], answer: 1, why: 'Every JAAGO mission starts by listening — needs first, plans second.' },
];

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

export interface ActivityItem {
  id: string;
  text: string;
  points: number;
  at: string;
}

/** Local calendar day (e.g. IST) so daily games reset at the member's midnight, not UTC's. */
export const todayKey = () => new Date().toLocaleDateString('en-CA');

/** Per-day "done" flags (riddle, quiz, sprint, pledge) and a points history. */
export function readDaily(): Record<string, boolean> {
  try {
    const raw = JSON.parse(localStorage.getItem('jaago_member_daily') || '{}');
    return raw.date === todayKey() ? raw.done || {} : {};
  } catch {
    return {};
  }
}

export function markDaily(key: string) {
  const done = { ...readDaily(), [key]: true };
  try {
    localStorage.setItem('jaago_member_daily', JSON.stringify({ date: todayKey(), done }));
  } catch {
    /* ignore */
  }
  return done;
}

/** Rule-based games (Memory Matrix levels, Math Sprint runs) are limited to this many per day. */
export const DAILY_GAME_LIMIT = 2;

/** How many plays of a game the member has used today (resets at local midnight). */
export function playsToday(game: string): number {
  try {
    const raw = JSON.parse(localStorage.getItem('jaago_game_plays') || '{}');
    return raw.date === todayKey() ? Number(raw.plays?.[game]) || 0 : 0;
  } catch {
    return 0;
  }
}

/** Records one play of a game today and returns the new count. */
export function addPlayToday(game: string): number {
  let plays: Record<string, number> = {};
  try {
    const raw = JSON.parse(localStorage.getItem('jaago_game_plays') || '{}');
    if (raw.date === todayKey()) plays = raw.plays || {};
  } catch {
    /* ignore */
  }
  plays[game] = (plays[game] || 0) + 1;
  try {
    localStorage.setItem('jaago_game_plays', JSON.stringify({ date: todayKey(), plays }));
  } catch {
    /* ignore */
  }
  return plays[game];
}

export function readActivity(): ActivityItem[] {
  try {
    return JSON.parse(localStorage.getItem('jaago_member_activity') || '[]');
  } catch {
    return [];
  }
}

export function pushActivity(text: string, points: number): ActivityItem[] {
  const list = [{ id: `a-${Date.now()}`, text, points, at: new Date().toISOString() }, ...readActivity()].slice(0, 30);
  try {
    localStorage.setItem('jaago_member_activity', JSON.stringify(list));
  } catch {
    /* ignore */
  }
  return list;
}

export const INTERESTS = ['Teaching', 'Health camps', 'Plantation', 'Blood donation', 'Women empowerment', 'De-addiction', 'Village development', 'Design & media', 'Event management', 'Fundraising (in-kind)'];

/* ── Riddle of the Day — short, JAAGO-themed riddles. One per day, rotating. ── */
export interface Riddle {
  q: string;
  answers: string[]; // accepted answers, lower-case
  hint: string;
  reveal: string; // the answer as shown, with a line tying it to JAAGO's work
}

export const RIDDLES: Riddle[] = [
  { q: 'I hold a flame in a cup of clay. Light me once and I push the dark away.', answers: ['diya', 'lamp', 'deepa', 'deep'], hint: 'Look closely at the JAAGO logo.', reveal: 'A diya — the lamp in the JAAGO logo, a symbol of awakening.' },
  { q: 'Planted by one, I shade many. I breathe in what you breathe out.', answers: ['tree', 'a tree', 'sapling', 'plant'], hint: 'Green Odisha plants hundreds of me every monsoon.', reveal: 'A tree — every sapling planted on a JAAGO drive.' },
  { q: 'I am given freely, carried in a bag of red. One gift of me can help save three.', answers: ['blood', 'blood donation'], hint: 'Health camps collect me, never sell me.', reveal: 'Blood — one donation can help up to three patients.' },
  { q: 'The more of me you give away, the more of me you keep.', answers: ['knowledge', 'education', 'learning', 'kindness'], hint: 'Teach for Basti shares me every week.', reveal: 'Knowledge — teaching never empties you.' },
  { q: 'I have leaves but no roots, a spine but no bones. Open me and a child can travel far.', answers: ['book', 'a book', 'books'], hint: 'Our donation drives collect me for basti schools.', reveal: 'A book — the most requested item in JAAGO donation drives.' },
  { q: 'I taste of the sea but I am a lake. Dolphins of Irrawaddy swim in me.', answers: ['chilika', 'chilka', 'chilika lake'], hint: "Asia's largest brackish-water lagoon, in Odisha.", reveal: 'Chilika Lake — Odisha’s pride, home to Irrawaddy dolphins.' },
  { q: 'I come in green and blue. Keep me apart and the earth breathes easy.', answers: ['dustbin', 'dustbins', 'bins', 'bin', 'waste bins', 'segregation', 'waste segregation'], hint: 'Wet waste in one, dry waste in the other.', reveal: 'Separate dustbins — waste segregation starts at home.' },
  { q: 'I am one word that means “wake up” — and the name of a movement.', answers: ['jaago', 'jago'], hint: 'You are on my dashboard.', reveal: 'JAAGO — awaken, and help others rise.' },
  { q: 'Many hands build me, yet no single hand owns me. When we stand together, I am there.', answers: ['unity', 'team', 'teamwork', 'community'], hint: 'The footer of our website says “Together, We Create Change.”', reveal: 'Unity — the heart of every JAAGO mission.' },
  { q: 'I cost nothing, take a second, and can change someone’s whole day.', answers: ['smile', 'a smile', 'kindness'], hint: 'You do it with your face.', reveal: 'A smile — the first thing every volunteer brings.' },
];

/** Same riddle for everyone on a given day. */
export function riddleOfDay(date = new Date()): { riddle: Riddle; index: number } {
  const start = new Date(date.getFullYear(), 0, 0).getTime();
  const day = Math.floor((date.getTime() - start) / 86400000);
  const index = day % RIDDLES.length;
  return { riddle: RIDDLES[index], index };
}

export const normalizeAnswer = (s: string) => s.toLowerCase().replace(/[^a-z\s]/g, '').replace(/\s+/g, ' ').trim();

/* ── Streaks: consecutive days an activity was completed (per Learn & Act tile) ── */
const STREAK_KEY = 'jaago_learn_streaks';
const localDay = (d = new Date()) => d.toLocaleDateString('en-CA'); // YYYY-MM-DD in local time

export function readStreakDays(): Record<string, string[]> {
  try {
    return JSON.parse(localStorage.getItem(STREAK_KEY) || '{}');
  } catch {
    return {};
  }
}

/** Mark today as done for an activity; returns the updated map. */
export function recordStreak(key: string): Record<string, string[]> {
  const all = readStreakDays();
  const today = localDay();
  const days = all[key] ?? [];
  if (!days.includes(today)) all[key] = [today, ...days].slice(0, 60);
  try {
    localStorage.setItem(STREAK_KEY, JSON.stringify(all));
  } catch {
    /* ignore */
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
