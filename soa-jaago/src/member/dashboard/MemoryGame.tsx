import { useEffect, useMemo, useRef, useState } from 'react';
import type { LucideIcon } from 'lucide-react';
import { GraduationCap, Leaf, HeartPulse, House, Users, ShieldCheck, Sparkles, Scale, RotateCcw, Timer, MousePointerClick } from 'lucide-react';
import { useStored } from './shared';

/** The 8 pillars of JAAGO as card faces. */
const PILLAR_CARDS: { id: string; name: string; icon: LucideIcon; color: string }[] = [
  { id: 'edu', name: 'Education', icon: GraduationCap, color: '#2563eb' },
  { id: 'env', name: 'Environment', icon: Leaf, color: '#16a34a' },
  { id: 'hea', name: 'Health', icon: HeartPulse, color: '#dc2626' },
  { id: 'vil', name: 'Village Development', icon: House, color: '#b45309' },
  { id: 'wom', name: 'Women Empowerment', icon: Users, color: '#db2777' },
  { id: 'add', name: 'Deliverance from Addiction', icon: ShieldCheck, color: '#0891b2' },
  { id: 'sel', name: 'Self-Refinement', icon: Sparkles, color: '#7c3aed' },
  { id: 'cus', name: 'Eradication of Evil Customs', icon: Scale, color: '#475569' },
];

interface Card {
  key: number;
  pid: string;
}

const shuffle = (): Card[] => {
  const deck = PILLAR_CARDS.flatMap((p, i) => [
    { key: i * 2, pid: p.id },
    { key: i * 2 + 1, pid: p.id },
  ]);
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
};

/** Memory game: find the 8 pillar pairs. Only your own best is kept. */
export default function MemoryGame({ onWin }: { onWin: () => void }) {
  const [deck, setDeck] = useState<Card[]>(shuffle);
  const [up, setUp] = useState<number[]>([]); // indexes currently face-up (max 2)
  const [matched, setMatched] = useState<Set<string>>(new Set());
  const [moves, setMoves] = useState(0);
  const [start, setStart] = useState<number | null>(null);
  const [now, setNow] = useState(Date.now());
  const [lastMatch, setLastMatch] = useState<string | null>(null);
  const [best, setBest] = useStored<number>('jaago_memory_best', 0);
  const lock = useRef(false);
  const won = matched.size === PILLAR_CARDS.length;
  const byId = useMemo(() => Object.fromEntries(PILLAR_CARDS.map((p) => [p.id, p])), []);

  useEffect(() => {
    if (!start || won) return;
    const t = window.setInterval(() => setNow(Date.now()), 500);
    return () => window.clearInterval(t);
  }, [start, won]);

  useEffect(() => {
    if (!won) return;
    if (!best || moves < best) setBest(moves);
    onWin();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [won]);

  const flip = (i: number) => {
    if (lock.current || up.includes(i) || matched.has(deck[i].pid) || won) return;
    if (!start) setStart(Date.now());
    const next = [...up, i];
    setUp(next);
    if (next.length < 2) return;
    setMoves((m) => m + 1);
    const [a, b] = next;
    if (deck[a].pid === deck[b].pid) {
      setMatched((s) => new Set(s).add(deck[a].pid));
      setLastMatch(deck[a].pid);
      setUp([]);
    } else {
      lock.current = true;
      window.setTimeout(() => {
        setUp([]);
        lock.current = false;
      }, 850);
    }
  };

  const restart = () => {
    setDeck(shuffle());
    setUp([]);
    setMatched(new Set());
    setMoves(0);
    setStart(null);
    setLastMatch(null);
  };

  const secs = start ? Math.round(((won ? now : Date.now()) - start) / 1000) : 0;

  return (
    <div className="mg">
      <div className="mg-top">
        <span>
          <MousePointerClick size={15} /> {moves} moves
        </span>
        <span>
          <Timer size={15} /> {secs}s
        </span>
        <span>
          {matched.size}/{PILLAR_CARDS.length} pillars
        </span>
        <button className="mdp-link" onClick={restart}>
          <RotateCcw size={14} /> Shuffle
        </button>
      </div>

      <div className="mg-grid" role="grid" aria-label="Memory cards">
        {deck.map((c, i) => {
          const p = byId[c.pid];
          const open = up.includes(i) || matched.has(c.pid);
          return (
            <button
              key={c.key}
              type="button"
              className={`mg-card${open ? ' is-open' : ''}${matched.has(c.pid) ? ' is-matched' : ''}`}
              style={{ ['--c' as string]: p.color }}
              onClick={() => flip(i)}
              aria-label={open ? p.name : 'Hidden card'}
              aria-pressed={open}
            >
              <span className="mg-card__inner">
                <span className="mg-card__back">
                  <img src="/images/jaago-logo.png" alt="" />
                </span>
                <span className="mg-card__front">
                  <p.icon size={26} />
                  <small>{p.name}</small>
                </span>
              </span>
            </button>
          );
        })}
      </div>

      <p className="mg-msg" aria-live="polite">
        {won
          ? `All eight pillars matched in ${moves} moves and ${secs}s${best === moves ? ' — a new personal best!' : best ? ` · your best is ${best} moves` : ''}`
          : lastMatch
            ? `Matched: ${byId[lastMatch].name}`
            : 'Flip two cards to find a matching pillar.'}
      </p>
    </div>
  );
}
