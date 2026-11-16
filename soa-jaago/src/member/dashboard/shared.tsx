import { useState } from 'react';
import RevealText from './RevealText';
import type { ReactNode } from 'react';
import type { MemberProfile } from '../memberAuth';
import type { MyActivity, impactStats } from '../memberImpact';

export type Tab = 'home' | 'opportunities' | 'learn' | 'community' | 'impact' | 'profile';
export type OppView = 'volunteer' | 'donate' | 'skills' | 'campaigns' | 'mine';

export interface DashCtx {
  profile: MemberProfile;
  stats: ReturnType<typeof impactStats>;
  activities: MyActivity[];
  addActivity: (a: Omit<MyActivity, 'id'>) => void;
  updateActivity: (refId: string, patch: Partial<MyActivity>) => void;
  removeActivity: (refId: string) => void;
  hasActivity: (refId: string) => MyActivity | undefined;
  go: (tab: Tab, sub?: OppView) => void;
  notify: (title: string, body?: string) => void;
  saveProfile: (p: MemberProfile) => void;
}

export const MEMBER_LABEL = { student: 'Student', local: 'Local resident', volunteer: 'Volunteer' } as const;

export const fmtDate = (isoDate: string) =>
  new Date(isoDate).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });

export function greeting() {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
}

/** Small localStorage-backed state for per-member conveniences (joined groups, read lessons…). */
export function useStored<T>(key: string, init: T) {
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
