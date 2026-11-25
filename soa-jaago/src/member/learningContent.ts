'use client';
// Learn & Act content from the API (learning/*): today's quiz and riddle, skill bites, field manuals and
// learning paths. The main admin manages all of it, so nothing here is hard-coded.
import { apiGet, rowsOf, type Page } from '../lib/api';
import { useApi } from '../lib/useApi';
import type { QuizQuestion, Riddle } from './memberGames';
import type { FieldManual } from './fieldManuals';
import type { LearningPath, SkillBite } from './memberImpact';

export interface TodayLearning {
  date: string;
  quiz: QuizQuestion[];
  riddle: Riddle | null;
}

export const useTodayLearning = () => {
  const s = useApi<TodayLearning>('learning/today', () => apiGet('learning/today/'));
  return { quiz: s.data?.quiz ?? [], riddle: s.data?.riddle ?? null, loading: s.loading };
};

export interface SkillBiteWithCheck extends SkillBite {
  check: { q: string; options: string[]; answer: number } | null;
}

export const useSkillBites = () => {
  const s = useApi<Page<SkillBiteWithCheck>>('learning/skill-bites', () => apiGet('learning/skill-bites/', { pageSize: 100 }));
  return { data: rowsOf(s.data), loading: s.loading };
};

export const useManuals = () => {
  const s = useApi<Page<FieldManual>>('learning/manuals', () => apiGet('learning/manuals/', { pageSize: 100 }));
  return { data: rowsOf(s.data), loading: s.loading };
};

interface ApiPath {
  id: string;
  title: string;
  cause: string;
  color: string;
  lessons: { id: string; title: string }[];
}

export const usePaths = () => {
  const s = useApi<Page<ApiPath>>('learning/paths', () => apiGet('learning/paths/', { pageSize: 100 }));
  const data: LearningPath[] = rowsOf(s.data).map((p) => ({ ...p, lessons: p.lessons.map((l) => l.title) }));
  return { data, loading: s.loading };
};
