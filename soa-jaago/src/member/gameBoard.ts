// SOA JAAGO — the Learn & Act game leaderboard.
//
// Rules (also in README "Game leaderboard"):
//  • Only the four games count: Daily Quiz, Riddle of the Day, Math Sprint and Memory Match.
//    Field Library, Skill Bites and Take Action never give leaderboard points.
//  • Every game is worth the same: GAME_POINTS for the first finish of the day. Replays, extra
//    Math Sprint runs and extra Memory Match levels the same day add nothing, so nobody can farm
//    points — the most anyone can earn is 4 × GAME_POINTS a day.
//  • Memory Match counts one cleared level per day.
//  • Weekly boards run Monday–Sunday (local time).
//
// FRONTEND DEMO: the member's own points live in localStorage and the other members are sample
// data. PRODUCTION: the server records one row per (member, game, day) with a unique constraint
// and serves the ranking; the "Update" button simply re-fetches it.
import { todayKey } from './memberGames';
import { LEADERBOARD_PEERS } from './memberImpact';

export const BOARD_GAMES = ['quiz', 'riddle', 'sprint', 'memory'] as const;
export type BoardGame = (typeof BOARD_GAMES)[number];
export const GAME_POINTS = 10;
export const BOARD_GAME_LABEL: Record<BoardGame, string> = { quiz: 'Daily Quiz', riddle: 'Riddle', sprint: 'Math Sprint', memory: 'Memory Match' };

const KEY = 'jaago_game_points';
const SNAP_KEY = 'jaago_game_board';

type History = Record<string, BoardGame[]>;
const readHistory = (): History => {
  try {
    return JSON.parse(localStorage.getItem(KEY) || '{}');
  } catch {
    return {};
  }
};

/** Credits a game for today. Returns true only for the first finish of that game today. */
export function awardGame(game: BoardGame): boolean {
  const h = readHistory();
  const day = todayKey();
  const list = h[day] ?? [];
  if (list.includes(game)) return false;
  h[day] = [...list, game];
  try {
    localStorage.setItem(KEY, JSON.stringify(h));
  } catch {
    /* ignore */
  }
  return true;
}

export const gamesCreditedToday = (): BoardGame[] => readHistory()[todayKey()] ?? [];

const dayKey = (d: Date) => d.toLocaleDateString('en-CA');

/** Monday 00:00 of the week `weeksAgo` weeks back. */
export function weekStart(now: Date, weeksAgo = 0) {
  const d = new Date(now);
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7) - weeksAgo * 7);
  return d;
}

function myPoints(from: Date, to: Date) {
  const h = readHistory();
  let n = 0;
  for (const d = new Date(from); d <= to; d.setDate(d.getDate() + 1)) n += (h[dayKey(d)]?.length ?? 0) * GAME_POINTS;
  return n;
}

/** Sample members: each plays a steady share of the games, so their totals grow through the week. */
const PEER_PACE = [0.95, 0.9, 0.8, 0.75, 0.7, 0.62, 0.55, 0.5, 0.42, 0.35];

function peerPoints(i: number, from: Date, to: Date, now: number) {
  const end = Math.min(to.getTime() + 864e5, now);
  const days = Math.max(0, (end - from.getTime()) / 864e5);
  // each sample member plays a steady share of the 4 daily games (never more than 4 a day)
  const games = Math.floor(days * BOARD_GAMES.length * (PEER_PACE[i] ?? 0.3));
  return games * GAME_POINTS;
}

export interface BoardRow {
  userId: string;
  userName: string;
  byline: string;
  avatar: string;
  value: number;
  rank: number;
}

export interface BoardSnapshot {
  run: 'this-week' | 'last-week';
  fromDate: string;
  toDate: string;
  fetchedAt: number;
  rankings: BoardRow[];
}

/** Builds the ranking as the server would return it (shape follows Trophy's LeaderboardCard data). */
export function fetchBoard(run: BoardSnapshot['run'], me: { id: string; name: string; byline: string; avatar: string }, now = Date.now()): BoardSnapshot {
  const from = weekStart(new Date(now), run === 'last-week' ? 1 : 0);
  const to = new Date(from);
  to.setDate(to.getDate() + 6);
  const rows = [
    ...LEADERBOARD_PEERS.map((p, i) => ({ userId: p.id, userName: p.name, byline: p.org, avatar: p.avatar, value: peerPoints(i, from, to, now) })),
    { userId: me.id, userName: me.name, byline: me.byline, avatar: me.avatar, value: myPoints(from, to) },
  ]
    .sort((a, b) => b.value - a.value || (a.userId === me.id ? -1 : b.userId === me.id ? 1 : a.userName.localeCompare(b.userName)))
    .map((r, i) => ({ ...r, rank: i + 1 }));
  const snap: BoardSnapshot = { run, fromDate: dayKey(from), toDate: dayKey(to), fetchedAt: now, rankings: rows };
  try {
    localStorage.setItem(SNAP_KEY, JSON.stringify(snap));
  } catch {
    /* ignore */
  }
  return snap;
}

/** The last fetched ranking (shown until the member presses Update). */
export function lastBoard(): BoardSnapshot | null {
  try {
    const s = JSON.parse(localStorage.getItem(SNAP_KEY) || 'null');
    return s && Array.isArray(s.rankings) ? s : null;
  } catch {
    return null;
  }
}
