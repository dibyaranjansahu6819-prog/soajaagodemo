import { useState } from 'react';
import { RefreshCw, Trophy, Crown, Info } from 'lucide-react';
import { fetchBoard, lastBoard, GAME_POINTS, BOARD_GAMES, BOARD_GAME_LABEL, gamesCreditedToday, type BoardSnapshot, type BoardRow } from '../gameBoard';
import type { MemberProfile } from '../memberAuth';
import { MEMBER_LABEL } from './shared';
import MagicBento from '../../components/ui/MagicBento';

const fmt = (iso: string) => new Date(`${iso}T00:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
const ago = (ms: number) => {
  const m = Math.floor(ms / 60000);
  if (m < 1) return 'just now';
  if (m < 60) return `${m} min ago`;
  const h = Math.floor(m / 60);
  return h < 24 ? `${h} h ago` : `${Math.floor(h / 24)} d ago`;
};

const MEDAL = ['is-gold', 'is-silver', 'is-bronze'];
/** "Ananya", or "Dr. Meena" when the first word is a title. */
const shortName = (n: string) => {
  const [a, b] = n.split(' ');
  return a.endsWith('.') && b ? `${a} ${b}` : a;
};

/**
 * Game leaderboard — a podium of the top 3 and where you stand, in the layout of Trophy's
 * LeaderboardCard (title, date window, podium + rankings, run selector), built in plain CSS.
 * It shows the last fetched ranking; "Update" fetches a fresh one.
 */
export default function GameLeaderboard({ profile }: { profile: MemberProfile }) {
  const me = { id: profile.id, name: profile.name, byline: profile.college ?? MEMBER_LABEL[profile.memberType], avatar: profile.avatar };
  const [snap, setSnap] = useState<BoardSnapshot>(() => {
    const s = lastBoard();
    return s && s.rankings.some((r) => r.userId === profile.id) ? s : fetchBoard('this-week', me);
  });
  const [spin, setSpin] = useState(0);
  const [openedAt] = useState(() => Date.now());

  const update = (run = snap.run) => {
    setSnap(fetchBoard(run, me));
    setSpin((n) => n + 1);
  };

  const rows = snap.rankings;
  const top = rows.slice(0, 3);
  const mine = rows.find((r) => r.userId === profile.id);
  const myIdx = mine ? mine.rank - 1 : -1;
  // you, with the members just above and below you
  const around = myIdx >= 3 ? rows.slice(Math.max(3, myIdx - 1), myIdx + 2) : rows.slice(3, 5);
  const third = top[2];
  const doneToday = gamesCreditedToday();

  const podium = [top[1], top[0], top[2]].filter(Boolean) as BoardRow[];

  return (
    <MagicBento columns={1} rowHeight={0} gap={0} radius={22} spotlightRadius={420} tiltDeg={4} className="gl-bento">
    <section className="gl magic-bento-card" aria-labelledby="gl-title" style={{ ['--card-accent' as string]: '#f59e0b' }}>
      <span className="magic-bento-card__glare" aria-hidden="true" />
      <header className="gl-head">
        <span className="gl-head__icon">
          <Trophy size={18} />
        </span>
        <div>
          <h2 id="gl-title">Game leaderboard</h2>
          <p>
            {fmt(snap.fromDate)} – {fmt(snap.toDate)} · last fetched {new Date(snap.fetchedAt).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })} ({ago(Math.max(0, openedAt - snap.fetchedAt))})
          </p>
        </div>
        <div className="gl-head__tools">
          <select value={snap.run} onChange={(e) => update(e.target.value as BoardSnapshot['run'])} aria-label="Leaderboard week">
            <option value="this-week">This week</option>
            <option value="last-week">Last week</option>
          </select>
          <button type="button" className="gl-update" onClick={() => update()}>
            <RefreshCw key={spin} size={15} className={spin ? 'is-spin' : ''} /> Update
          </button>
        </div>
      </header>

      <div className="gl-podium" key={`${snap.fetchedAt}`}>
        {podium.map((r) => (
          <div key={r.userId} className={`gl-step ${MEDAL[r.rank - 1]}${r.userId === profile.id ? ' is-me' : ''}`}>
            <span className="gl-step__face">
              {r.rank === 1 && <Crown size={18} className="gl-crown" />}
              <img src={r.avatar} alt="" loading="lazy" />
            </span>
            <strong>{r.userId === profile.id ? 'You' : shortName(r.userName)}</strong>
            <small>{r.value} pts</small>
            <span className="gl-step__block">{r.rank}</span>
          </div>
        ))}
      </div>

      <ol className="gl-list">
        {around.map((r) => (
          <li key={r.userId} className={r.userId === profile.id ? 'is-me' : ''}>
            <span className="gl-rank">#{r.rank}</span>
            <img src={r.avatar} alt="" loading="lazy" />
            <div>
              <strong>{r.userId === profile.id ? `${r.userName} (you)` : r.userName}</strong>
              <small>{r.byline}</small>
            </div>
            <b>{r.value} pts</b>
          </li>
        ))}
      </ol>

      {mine && (
        <p className="gl-you">
          You’re <b>#{mine.rank}</b> of {rows.length}
          {mine.rank > 3 && third ? ` · ${Math.max(0, third.value - mine.value)} pts behind #3` : ' · on the podium!'}
          {' · '}today: {doneToday.length}/{BOARD_GAMES.length} games counted
        </p>
      )}

      <p className="gl-rules">
        <Info size={13} /> {BOARD_GAMES.map((g) => BOARD_GAME_LABEL[g]).join(', ')} each give {GAME_POINTS} pts — once per game per day (Memory
        Match: one level a day). Library, Skill Bites and Take Action don’t count.
      </p>
    </section>
    </MagicBento>
  );
}
