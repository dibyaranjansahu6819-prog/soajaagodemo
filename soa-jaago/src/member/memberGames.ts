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

const todayKey = () => new Date().toISOString().slice(0, 10);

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
