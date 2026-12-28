'use client';
// SOA JAAGO — the signed-in member's data, loaded from the API and shared by every dashboard tab.
//
// `useMemberHub()` loads: member/impact/ (counts, pillars), member/contributions/ (timeline),
// me/commitments/ (upcoming events / squads / campaigns), member/skill-requests/ + member/skill-offers/,
// member/challenges/ + member/pledges/. Actions (register, claim, donate, offer…) call the API and then
// reload. The server decides everything that counts; nothing here writes status, hours or badges.
import { useCallback, useEffect, useMemo, useState } from 'react';
import { apiGet, apiPost, errorMessage, type Page } from '../lib/api';
import { clearApiCache } from '../lib/useApi';
import type { Contribution, MyActivity, Pillar, SkillRequest } from './memberImpact';
import type { FieldRole } from './fieldData';

export interface ImpactResponse {
  jaagoId: string;
  badge: { semester: number; entrySemester: number; [k: string]: unknown };
  goal: { goal: number; pct: number; left: number };
  stats: { hours: number; missions: number; donations: number; skills: number; pending: number };
  pillarCounts: Record<Pillar, number>;
  recent: Contribution[];
}

export interface CommitmentRow {
  type: 'event' | 'mission' | 'campaign';
  id: number;
  title: string;
  date: string | null;
  status: 'REGISTERED' | 'WAITLISTED' | 'CLAIMED' | 'JOINED';
  position: number | null;
  role: FieldRole | null;
}

export interface ChallengeItem {
  id: string;
  title: string;
  days: number;
  cause: string;
  proof: string;
}

export interface PledgeEntry {
  id: number;
  challengeId: string;
  title: string;
  days: number;
  cause: string | null;
  proofHint: string;
  status: string;
  step: number;
  takenAt: string;
  dueAt: string;
  daysLeft: number;
  proof: string | null;
  proofPhoto: string | null;
  proofSentAt: string | null;
}

export interface SkillOffer {
  id: number;
  requestId: string;
  title: string;
  org: string;
  skill: string;
  status: 'pending' | 'verified' | 'not_accepted';
  offeredAt: string;
}

export interface DonationInput {
  category: string;
  quantity: number;
  dropPoint: string;
  description: string;
}

const fmtShort = (iso: string | null) =>
  iso ? new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) : 'Date to be announced';

export const refKey = (type: string, id: string | number) => `${type}:${id}`;

export interface MemberHub {
  loading: boolean;
  error: string | null;
  impact: ImpactResponse | null;
  contributions: Contribution[];
  commitments: CommitmentRow[];
  /** commitments as the dashboard's "my activities" list (refId = "event:3", "mission:7", "campaign:2") */
  activities: MyActivity[];
  skillRequests: SkillRequest[];
  skillOffers: SkillOffer[];
  challenges: ChallengeItem[];
  pledges: PledgeEntry[];
  reload: () => Promise<void>;
  registerEvent: (id: string | number, answers?: Record<string, string>) => Promise<CommitmentRow['status'] | null>;
  cancelEvent: (id: string | number) => Promise<void>;
  claimMission: (id: string | number, role: FieldRole) => Promise<CommitmentRow['status'] | null>;
  leaveMission: (id: string | number) => Promise<void>;
  joinCampaign: (id: string | number) => Promise<void>;
  donate: (d: DonationInput) => Promise<void>;
  offerSkill: (requestId: string) => Promise<void>;
  takePledge: (challengeId: string) => Promise<void>;
  sendPledgeProof: (pledgeId: number, proof: string, photo: File) => Promise<void>;
  logHours: (d: { title: string; kind: 'mission' | 'skill'; pillar?: string; hours: number; date: string }) => Promise<void>;
}

export function useMemberHub(notify: (title: string, body?: string) => void, enabled = true): MemberHub {
  const [state, setState] = useState<{
    loading: boolean;
    error: string | null;
    impact: ImpactResponse | null;
    contributions: Contribution[];
    commitments: CommitmentRow[];
    skillRequests: SkillRequest[];
    skillOffers: SkillOffer[];
    challenges: ChallengeItem[];
    pledges: PledgeEntry[];
  }>({ loading: true, error: null, impact: null, contributions: [], commitments: [], skillRequests: [], skillOffers: [], challenges: [], pledges: [] });

  const load = useCallback(async () => {
    try {
      const [impact, contrib, commits, reqs, offers, chal, pledges] = await Promise.all([
        apiGet<ImpactResponse>('member/impact/'),
        apiGet<Page<Contribution>>('member/contributions/', { limit: 100 }),
        apiGet<{ results: CommitmentRow[] }>('me/commitments/', { pageSize: 100 }),
        apiGet<{ requests: SkillRequest[] }>('member/skill-requests/'),
        apiGet<{ offers: SkillOffer[] }>('member/skill-offers/'),
        apiGet<{ challenges: ChallengeItem[] }>('member/challenges/'),
        apiGet<{ pledges: PledgeEntry[] }>('member/pledges/'),
      ]);
      setState({
        loading: false,
        error: null,
        impact,
        contributions: (contrib as unknown as { results: Contribution[] }).results ?? [],
        commitments: commits.results ?? [],
        skillRequests: reqs.requests ?? [],
        skillOffers: offers.offers ?? [],
        challenges: chal.challenges ?? [],
        pledges: pledges.pledges ?? [],
      });
    } catch (e) {
      setState((s) => ({ ...s, loading: false, error: errorMessage(e, 'Could not load your dashboard.') }));
    }
  }, []);

  useEffect(() => {
    if (enabled) void load();
  }, [load, enabled]);

  const activities = useMemo<MyActivity[]>(
    () =>
      state.commitments.map((c) => {
        const waitlisted = c.status === 'WAITLISTED';
        return {
          id: refKey(c.type, c.id),
          refId: refKey(c.type, c.id),
          kind: c.type,
          title: c.title,
          when: c.type === 'campaign' ? (c.date ? `Until ${fmtShort(c.date)}` : 'Ongoing') : fmtShort(c.date),
          status: 'upcoming' as const,
          detail: waitlisted ? `Waitlisted${c.position ? ` · #${c.position} in line` : ''}` : c.role ? `Role: ${c.role}` : undefined,
        };
      }),
    [state.commitments],
  );

  /** Run an action, reload, and turn failures into a toast instead of an exception. */
  const act = useCallback(
    async <T,>(fn: () => Promise<T>, fail = 'That did not work.'): Promise<T | null> => {
      try {
        const out = await fn();
        // lists the public pages show (squad counts, event capacity) changed too
        clearApiCache('public/');
        await load();
        return out;
      } catch (e) {
        notify(fail, errorMessage(e));
        return null;
      }
    },
    [load, notify],
  );

  return {
    ...state,
    activities,
    reload: load,
    registerEvent: async (id, answers) => {
      const r = await act(
        () => apiPost<{ status: CommitmentRow['status'] }>(`events/${id}/register/`, answers ? { answers } : undefined),
        'Could not register',
      );
      return r?.status ?? null;
    },
    cancelEvent: async (id) => {
      await act(() => apiPost(`events/${id}/cancel/`), 'Could not cancel');
    },
    claimMission: async (id, role) => {
      const r = await act(() => apiPost<{ status: CommitmentRow['status'] }>(`missions/${id}/claim/`, { role }), 'Could not claim a spot');
      return r?.status ?? null;
    },
    leaveMission: async (id) => {
      await act(() => apiPost(`missions/${id}/leave/`), 'Could not leave the squad');
    },
    joinCampaign: async (id) => {
      await act(() => apiPost(`campaigns/${id}/join/`), 'Could not join the campaign');
    },
    donate: async (d) => {
      const r = await act(() => apiPost('member/donations/', d), 'Could not register the donation');
      if (r) notify('Donation registered', 'Drop it off and our desk will verify it — it shows as verified after the check.');
    },
    offerSkill: async (requestId) => {
      const r = await act(() => apiPost('member/skill-offers/', { requestId }), 'Could not send the offer');
      if (r) notify('Offer sent', 'The organisation will confirm and share the brief.');
    },
    takePledge: async (challengeId) => {
      const r = await act(() => apiPost('member/pledges/', { challengeId }), 'Could not take the pledge');
      if (r) notify('Pledge taken', 'Send your proof before the deadline.');
    },
    sendPledgeProof: async (pledgeId, proof, photo) => {
      const form = new FormData();
      form.append('proof', proof);
      form.append('photo', photo);
      const r = await act(() => apiPost(`member/pledges/${pledgeId}/proof/`, form, { raw: true }), 'Could not send the proof');
      if (r) notify('Proof sent', 'A coordinator will verify it.');
    },
    logHours: async (d) => {
      const r = await act(() => apiPost('member/log-hours/', d), 'Could not log the hours');
      if (r) notify('Hours submitted', 'They count once a coordinator verifies them.');
    },
  };
}
