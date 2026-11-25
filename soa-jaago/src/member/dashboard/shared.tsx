import { useState } from 'react';
import RevealText from './RevealText';
import type { ReactNode } from 'react';
import type { MemberProfile } from '../memberAuth';
import type { Contribution, MyActivity, Pillar } from '../memberImpact';
import type { MemberHub } from '../memberHub';
import { getLearning, patchLearning, useLearning, type LearningData } from '../learningStore';

export type Tab = 'home' | 'opportunities' | 'learn' | 'community' | 'impact' | 'profile';
export type OppView = 'volunteer' | 'donate' | 'skills' | 'campaigns' | 'mine';

/** What the Home / Impact / Opportunities tabs read — built from the API in MemberDashboard. */
export interface MemberStats {
  all: Contribution[];
  verified: Contribution[];
  pending: Contribution[];
  hours: number;
  /** missions and events attended — QR-verified by the organiser on site */
  missions: number;
  donations: number;
  skills: number;
  /** verified activities per pillar, computed by the server */
  pillarCounts: Record<Pillar, number>;
}

export interface DashCtx {
  profile: MemberProfile;
  stats: MemberStats;
  /** my upcoming events / squads / campaigns (refId = "event:3", "mission:7", "campaign:2") */
  activities: MyActivity[];
  hub: MemberHub;
  hasActivity: (refId: string) => MyActivity | undefined;
  go: (tab: Tab, sub?: OppView) => void;
  notify: (title: string, body?: string) => void;
}

export const MEMBER_LABEL = { student: 'Student', local: 'Local resident', volunteer: 'Volunteer' } as const;

export const fmtDate = (isoDate: string) =>
  new Date(isoDate).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });

export function greeting() {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
}

/** Learn & Act progress that lives on the server (member/learning/): localStorage key → progress field. */
const SERVER_KEYS = {
  jaago_sprint_best: 'sprintBest',
  jaago_skillbites_read: 'skillBitesRead',
  jaago_manuals_read: 'manualsRead',
  jaago_manuals_time: 'manualsTime',
  jaago_learning_paths: 'learningPaths',
  jaago_matrix: 'matrix',
} as const satisfies Record<string, keyof LearningData>;

/**
 * State for small per-member conveniences. Learn & Act progress keys (see SERVER_KEYS) are saved on the
 * server; anything else (a dismissed reminder, a display preference) stays in this browser only.
 */
export function useStored<T>(key: string, init: T) {
  const local = useLocalStored<T>(key, init);
  const server = useLearning();
  const field = (SERVER_KEYS as Record<string, keyof LearningData>)[key];
  if (!field) return local;
  const value = server.data[field] as unknown as T;
  const setServer = (next: T | ((prev: T) => T)) => {
    const cur = getLearning().data[field] as unknown as T;
    const v = typeof next === 'function' ? (next as (p: T) => T)(cur) : next;
    patchLearning({ [field]: v } as Partial<LearningData>);
  };
  return [value, setServer] as const;
}

function useLocalStored<T>(key: string, init: T) {
  const [val, setVal] = useState<T>(() => {
    try {
      const raw = localStorage.getItem(key);
      return raw ? (JSON.parse(raw) as T) : init;
    } catch {
      return init;
    }
  });
  const set = (next: T | ((prev: T) => T)) =>
    setVal((prev) => {
      const v = typeof next === 'function' ? (next as (p: T) => T)(prev) : next;
      try {
        localStorage.setItem(key, JSON.stringify(v));
      } catch {
        /* ignore */
      }
      return v;
    });
  return [val, set] as const;
}

export function SectionHead({ title, sub, action }: { title: string; sub?: string; action?: ReactNode }) {
  return (
    <div className="mdp-head">
      <div>
        <h2>
          <RevealText text={title} />
        </h2>
        {sub && <p>{sub}</p>}
      </div>
      {action}
    </div>
  );
}

export function PageHead({ eyebrow, title, sub, children }: { eyebrow: string; title: string; sub: string; children?: ReactNode }) {
  return (
    <header className="mdp-pagehead">
      <div>
        <span className="mdp-eyebrow">{eyebrow}</span>
        <h1>
          <RevealText text={title} />
        </h1>
        <p>{sub}</p>
      </div>
      {children}
    </header>
  );
}

export const STATUS_LABEL = { upcoming: 'Upcoming', pending: 'Pending verification', completed: 'Completed' } as const;
