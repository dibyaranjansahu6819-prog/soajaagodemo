'use client';
// SOA JAAGO — Jaago Voices API layer (community/*). Maps the backend's JSON onto the frontend types in
// data/communityData.ts (ids become strings) and wraps each endpoint. The server decides everything that counts:
// who may post, daily limits, scores, hiding. Reading is public; the rest needs a signed-in member.
import { createContext, useContext } from 'react';
import { apiDelete, apiGet, apiPost, mediaUrl, publicGet, type Page } from '../lib/api';
import type { Discussion, Poll, Person, Reply } from '../data/communityData';
import type { CommunityAccess } from './communityAccess';

type Raw = Record<string, unknown> & { id: number | string };

export function mapPost(p: Raw): Discussion {
  const r = p as unknown as Discussion & { id: number };
  return { ...r, id: String(r.id), avatar: mediaUrl(r.avatar) || '/images/jaago-logo.png' };
}

export interface ApiReply {
  id: number;
  parentId: number | null;
  text: string;
  author: string;
  avatar: string;
  org: string;
  badge: string;
  likes: number;
  hoursAgo: number;
  children: ApiReply[];
}

export function mapReply(r: ApiReply): Reply {
  return {
    id: String(r.id),
    author: r.author,
    avatar: mediaUrl(r.avatar) || '/images/jaago-logo.png',
    org: r.org,
    text: r.text,
    hoursAgo: r.hoursAgo,
    likes: r.likes,
    children: (r.children ?? []).map(mapReply),
  };
}

interface ApiPoll {
  id: number;
  question: string;
  setBy: string;
  status: 'LIVE' | 'ENDED';
  endsAt: string | null;
  options: { id: number; label: string; emoji: string; tone: 'green' | 'pink' | 'blue' | 'yellow'; votes: number }[];
}

function endsIn(poll: ApiPoll): string {
  if (!poll.endsAt) return poll.status === 'LIVE' ? 'Open until an admin ends it' : 'Ended';
  const ms = new Date(poll.endsAt).getTime() - Date.now();
  if (poll.status === 'ENDED' || ms <= 0) {
    const ago = Math.max(0, -ms) / 3_600_000;
    return ago < 1 ? 'Ended just now' : ago < 24 ? `Ended ${Math.round(ago)}h ago` : `Ended ${Math.round(ago / 24)} days ago`;
  }
  const h = ms / 3_600_000;
  return h < 1 ? `Ends in ${Math.max(1, Math.round(h * 60))} min` : h < 48 ? `Ends in ${Math.round(h)}h` : `Ends in ${Math.round(h / 24)} days`;
}

export function mapPoll(p: ApiPoll): Poll {
  return {
    id: String(p.id),
    question: p.question,
    setBy: p.setBy,
    status: p.status,
    endsIn: endsIn(p),
    options: p.options.map((o) => ({ id: String(o.id), label: o.label, emoji: o.emoji, tone: o.tone, votes: o.votes })),
  };
}

export type SortKey = 'trending' | 'latest' | 'popular' | 'viewed';

export interface FeedQuery {
  sort: SortKey;
  theme: string;
  kind?: string;
  q?: string;
  limit?: number;
  offset?: number;
}

export const voices = {
  feed: async (q: FeedQuery) => {
    const page = await publicGet<Page<Raw>>('community/posts/', {
      sort: q.sort,
      theme: q.theme === 'all' ? '' : q.theme,
      kind: q.kind,
      q: q.q,
      limit: q.limit ?? 30,
      offset: q.offset ?? 0,
    });
    return { posts: page.results.map(mapPost), count: page.count };
  },
  highlights: async () => {
    const h = await publicGet<{ spotlight: Raw[]; ideaOfWeek: Raw | null }>('community/highlights/');
    return { spotlight: h.spotlight.map(mapPost), ideaOfWeek: h.ideaOfWeek ? mapPost(h.ideaOfWeek) : null };
  },
  thread: async (postId: string) => {
    const t = await publicGet<{ replies: ApiReply[]; total: number }>(`community/posts/${postId}/replies/`);
    return { replies: t.replies.map(mapReply), total: t.total };
  },
  newPosts: async (after: string, theme: string, kind?: string) => {
    const r = await publicGet<{ count: number; more: boolean; posts: Raw[] }>('community/posts/new/', { after, theme: theme === 'all' ? '' : theme, kind });
    return { count: r.count, more: r.more, posts: r.posts.map(mapPost) };
  },
  pulse: () =>
    publicGet<{
      writingToday: number;
      postsToday: number;
      repliesToday: number;
      recent: { verb: string; who: string; avatar: string; title: string; hoursAgo: number }[];
    }>('community/pulse/'),
  polls: async () => {
    const page = await publicGet<Page<ApiPoll>>('community/polls/');
    return page.results.map(mapPoll);
  },
  updates: async () => {
    const r = await publicGet<{ updates: { id: number; title: string; body: string; date: string; hoursAgo: number }[] }>('community/updates/');
    return r.updates.map((u) => ({ id: String(u.id), title: u.title, body: u.body, date: u.date }));
  },

  // ---- signed-in member
  access: () => apiGet<CommunityAccess>('community/access/'),
  myState: () =>
    apiGet<{ votes: Record<string, -1 | 1>; likes: number[]; saved: number[]; drafts: number; reported: string[] }>('community/me/state/'),
  myPollVotes: () => apiGet<{ votes: Record<string, number> }>('community/polls/my-votes/'),
  votePoll: async (pollId: string, optionId: string) => {
    const r = await apiPost<{ poll: ApiPoll; myVote: number }>(`community/polls/${pollId}/vote/`, { optionId: Number(optionId) });
    return { poll: mapPoll(r.poll), myVote: String(r.myVote) };
  },
  createPost: async (input: { kind: string; theme: string; title: string; excerpt: string; draftId?: number }) => {
    const r = await apiPost<{ post: Raw; access: CommunityAccess }>('community/posts/', input);
    return { post: mapPost(r.post), access: r.access };
  },
  reply: async (postId: string, text: string, parentId?: string) => {
    const r = await apiPost<{ reply: ApiReply; access: CommunityAccess }>(`community/posts/${postId}/replies/`, {
      text,
      ...(parentId ? { parentId: Number(parentId) } : {}),
    });
    return { reply: mapReply(r.reply), access: r.access };
  },
  vote: (postId: string, value: -1 | 0 | 1) => apiPost<{ upvotes: number; myVote: number }>(`community/posts/${postId}/vote/`, { value }),
  like: (replyId: string, liked: boolean) => apiPost<{ likes: number; liked: boolean }>(`community/replies/${replyId}/like/`, { liked }),
  save: (postId: string, saved: boolean) => apiPost<{ saved: boolean }>(`community/posts/${postId}/save/`, { saved }),
  saved: async () => {
    const page = await apiGet<Page<Raw>>('community/saved/', { limit: 50 });
    return page.results.map(mapPost);
  },
  drafts: async () => {
    const r = await apiGet<{ drafts: { id: number; kind: string; theme: string; title: string; excerpt: string }[] }>('community/drafts/');
    return r.drafts;
  },
  saveDraft: (input: { kind: string; theme: string; title: string; excerpt: string }) =>
    apiPost<{ id: number; kind: string; theme: string; title: string; excerpt: string }>('community/drafts/', input),
  deleteDraft: (id: number) => apiDelete(`community/drafts/${id}/`),
  report: (type: 'post' | 'reply', targetId: string, reason: string) =>
    apiPost<{ reported?: boolean }>('community/reports/', { type, targetId: Number(targetId), reason }),
  people: async (q = '') => {
    const page = await apiGet<Page<Person & { id: number }>>('community/people/', { q, limit: 50 });
    return page.results.map((p) => ({ ...p, id: String(p.id), avatar: mediaUrl(p.avatar) || '/images/jaago-logo.png', score: 0 }));
  },

  // ---- disclaimer & vouching (Person 1's endpoints)
  disclaimer: () => apiGet<{ currentVersion: number; accepted: boolean; acceptedAt: string | null }>('member/disclaimer/'),
  acceptDisclaimer: (version: number) =>
    apiPost('member/disclaimer/', { version, guidelines: true, privacyPolicy: true, recordsKept: true }),
  trust: () =>
    apiGet<{
      status: string;
      offline: number;
      needed: number;
      canVouch: boolean;
      vouchedBy: { name: string; mainAdmin: boolean } | null;
      vouchesGiven: { jaagoId: string; note: string; at: string }[];
    }>('community/trust/'),
  vouch: (input: { jaagoId: string; regNo: string; note: string }) => apiPost('member/vouch/', input),
};

/** Fire-and-forget: tell the server a post was opened (counted once per reader per hour). */
export const countPostView = (postId: string) => {
  void apiPost(`community/posts/${postId}/view/`).catch(() => undefined);
};

// ---- actions the thread widgets need, supplied by the page (so the widgets stay presentational)
export interface VoicesActions {
  /** reply ids the member liked */
  likedReplies: Set<string>;
  postReply: (postId: string, text: string, parentId?: string) => Promise<Reply | null>;
  likeReply: (replyId: string, liked: boolean) => Promise<number | null>;
}

export const VoicesActionsContext = createContext<VoicesActions | null>(null);
export const useVoicesActions = () => useContext(VoicesActionsContext);

// ---- people avatars etc. (re-export for convenience)
export type { Discussion, Poll, Person, Reply };
