// SOA JAAGO — the Learn & Act game leaderboard (backend: game-complete/ and game-board/).
//
// Rules (the server enforces them; also in README "Game leaderboard"):
//  • Only the four games count: Daily Quiz, Riddle of the Day, Math Sprint and Memory Match.
//  • Every game is worth the same: GAME_POINTS for the first finish of the day. Replays, extra Math Sprint
//    runs and extra Memory Match levels the same day add nothing — the most anyone can earn is
//    4 × GAME_POINTS a day.
//  • Weekly boards run Monday–Sunday (local time, Asia/Kolkata).
import { apiGet } from '../lib/api';
import { mediaUrl } from '../lib/api';
import { completeGame, getLearning, type GameSpot } from './learningStore';

export const BOARD_GAMES = ['quiz', 'riddle', 'sprint', 'memory'] as const;
export type BoardGame = (typeof BOARD_GAMES)[number];
export const GAME_POINTS = 10;
export const BOARD_GAME_LABEL: Record<BoardGame, string> = { quiz: 'Daily Quiz', riddle: 'Riddle', sprint: 'Math Sprint', memory: 'Memory Match' };

/** Tells the server a game was finished; true only for the first finish of that game today. */
export const awardGame = (game: BoardGame): Promise<boolean> => completeGame(game as GameSpot);

/** Games the server has counted for today. */
export const gamesCreditedToday = (): BoardGame[] => getLearning().todayGames.filter((g): g is BoardGame => (BOARD_GAMES as readonly string[]).includes(g));

export interface BoardRow {
  userId: string;
  userName: string;
  byline: string;
  avatar: string;
  value: number;
  rank: number;
  isMe: boolean;
}

export interface BoardSnapshot {
  run: 'this-week' | 'last-week';
  fromDate: string;
  toDate: string;
  fetchedAt: number;
  /** podium (ranks 1–3) followed by the rows around the member */
  rankings: BoardRow[];
  totalRanked: number;
  /** where the member stands (also set when they have no points yet and so are on neither list) */
  me: { rank: number; value: number } | null;
}

interface ApiRow {
  rank: number;
  name: string;
  byline: string;
  avatar: string | null;
  value: number;
  isMe: boolean;
}
interface ApiBoard {
  run: BoardSnapshot['run'];
  fromDate: string;
  toDate: string;
  fetchedAt: number;
  totalRanked: number;
  podium: ApiRow[];
  around: ApiRow[];
  me?: { rank: number; value: number } | null;
}

const toRow = (r: ApiRow): BoardRow => ({
  userId: `${r.rank}:${r.name}`,
  userName: r.name,
  byline: r.byline,
  avatar: mediaUrl(r.avatar) || '/images/jaago-logo.png',
  value: r.value,
  rank: r.rank,
  isMe: r.isMe,
});

/** The ranking for this week or last week, as the server computed it. */
export async function fetchBoard(run: BoardSnapshot['run']): Promise<BoardSnapshot> {
  const b = await apiGet<ApiBoard>('game-board/', { run });
  const seen = new Set<number>();
  const rankings = [...b.podium, ...b.around].filter((r) => (seen.has(r.rank) ? false : (seen.add(r.rank), true))).map(toRow);
  return { run: b.run, fromDate: b.fromDate, toDate: b.toDate, fetchedAt: b.fetchedAt, rankings, totalRanked: b.totalRanked, me: b.me ? { rank: b.me.rank, value: b.me.value } : null };
}
