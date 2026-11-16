import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Lock, Star, RotateCcw, ChevronLeft, ChevronRight, Timer, Snowflake, Brain, Sparkles } from 'lucide-react';
import { MM_LEVELS, MM_PILLARS, MM_DECOYS, MM_PHOTOS } from '../memoryLevels';
import type { MMLevel, PillarKey } from '../memoryLevels';
import { DAILY_GAME_LIMIT, playsToday, addPlayToday, todayKey } from '../memberGames';
import { useStored } from './shared';

/**
 * Impact Memory Matrix — match each community NEED to its JAAGO ACTION.
 * 10 levels that add a timer, fact flashes, decoys, a preview, a mid-game shuffle, a pillar
 * tracker and a lockout. Levels unlock one after another; members can clear 2 levels a day.
 * Learning points are separate from the verified JAAGO score.
 */
interface Card {
  id: string;
  kind: 'need' | 'action' | 'decoy';
  pair: number;
  text: string;
  pillar?: PillarKey;
}
interface Progress {
  cleared: number[];
  points: number;
  daily: Record<string, number[]>; // date → levels that already earned today's bonus
  bestTime: Record<number, number>;
}

const GAME = 'memory';
const shuffle = <T,>(a: T[]) => {
  const b = [...a];
  for (let i = b.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [b[i], b[j]] = [b[j], b[i]];
  }
  return b;
};

function deal(level: MMLevel): Card[] {
  const cards: Card[] = [];
  level.pairs.forEach((p, i) => {
    cards.push({ id: `n${i}`, kind: 'need', pair: i, text: p.need, pillar: p.pillar });
    cards.push({ id: `a${i}`, kind: 'action', pair: i, text: p.action, pillar: p.pillar });
  });
  shuffle(MM_DECOYS)
    .slice(0, level.decoys ?? 0)
    .forEach((t, i) => cards.push({ id: `d${i}`, kind: 'decoy', pair: -1, text: t }));
  return shuffle(cards);
}

export default function MemoryMatrix({ onWin }: { onWin: () => void }) {
  const [prog, setProg] = useStored<Progress>('jaago_matrix', { cleared: [], points: 0, daily: {}, bestTime: {} });
  const [level, setLevel] = useState<MMLevel | null>(null);
  const [plays, setPlays] = useState(() => playsToday(GAME));
  const [run, setRun] = useState(0); // bumps on restart / next level so the board is re-dealt
  const highest = prog.cleared.length ? Math.max(...prog.cleared) : 0;

  if (!level) {
    const left = Math.max(0, DAILY_GAME_LIMIT - plays);
    return (
      <div className="mmx-select">
        <header className="mmx-select__head">
          <div>
            <span className="mdp-eyebrow">Impact Memory Matrix</span>
            <h3>Connect the need to the action.</h3>
            <p>
              Flip two cards — a community <b>need</b> and the JAAGO <b>action</b> that answers it. Clear a level to unlock the next.
            </p>
          </div>
          <div className="mmx-select__stats">
            <span>
              <Star size={14} /> Best: {highest ? `Level ${highest}` : '—'}
            </span>
            <span>
              <Sparkles size={14} /> {prog.points} learning pts
            </span>
            <span className={left ? '' : 'is-out'}>
              <Timer size={14} /> {left}/{DAILY_GAME_LIMIT} level clears left today
            </span>
          </div>
        </header>
        <div className="mmx-levels">
          {MM_LEVELS.map((L) => {
            const cleared = prog.cleared.includes(L.n);
            const open = L.n === 1 || prog.cleared.includes(L.n - 1);
            const blocked = !open || !left;
            const why = !open ? `Clear Level ${L.n - 1} first to unlock` : !left ? 'You’ve cleared today’s 2 levels — come back tomorrow' : `${L.pairs.length} pairs${L.timer ? ` · ${L.timer}s` : ''} · ${L.mechanic}`;
            return (
              <button key={L.n} className={`mmx-level tier-${L.tier}${cleared ? ' is-cleared' : ''}${blocked ? ' is-locked' : ''}`} disabled={blocked} onClick={() => setLevel(L)} title={why}>
                <span className="mmx-level__n">{L.n}</span>
                <span className="mmx-level__mark">{!open ? <Lock size={15} /> : cleared ? <Star size={15} fill="currentColor" /> : <span className="mmx-dot" />}</span>
                <strong>{L.name}</strong>
                <small>{why}</small>
              </button>
            );
          })}
        </div>
        <p className="mmx-note">Learning points are just for practice — they don’t change your verified JAAGO score. You can clear {DAILY_GAME_LIMIT} levels a day — failed tries don’t count.</p>
      </div>
    );
  }

  return (
    <MatrixGame
      key={`${level.n}-${run}`}
      level={level}
      onExit={() => setLevel(null)}
      onNext={(L) => {
        setLevel(L);
        setRun((r) => r + 1);
      }}
      canPlayMore={plays < DAILY_GAME_LIMIT}
      progress={prog}
      onClear={(secondsLeft, seconds) => {
        const date = todayKey();
        const first = !prog.cleared.includes(level.n);
        const dailyDone = (prog.daily[date] ?? []).includes(level.n);
        let pts = first ? level.first : dailyDone ? 0 : level.daily;
        if (level.bonus && secondsLeft !== null && secondsLeft >= level.bonus.secondsLeft) pts += level.bonus.pts;
        setProg((p) => ({
          cleared: p.cleared.includes(level.n) ? p.cleared : [...p.cleared, level.n],
          points: p.points + pts,
          daily: { [date]: [...(p.daily[date] ?? []), level.n] },
          bestTime: { ...p.bestTime, [level.n]: Math.min(p.bestTime[level.n] ?? Infinity, seconds) },
        }));
        setPlays(addPlayToday(GAME)); // a cleared level uses one of today's plays
        onWin();
        return pts;
      }}
    />
  );
}

function MatrixGame({
  level,
  onExit,
  onNext,
  canPlayMore,
  progress,
  onClear,
}: {
  level: MMLevel;
  onExit: () => void;
  onNext: (L: MMLevel) => void;
  canPlayMore: boolean;
  progress: Progress;
  onClear: (secondsLeft: number | null, seconds: number) => number;
}) {
  const [cards, setCards] = useState<Card[]>(() => deal(level));
  const [open, setOpen] = useState<string[]>([]);
  const [matched, setMatched] = useState<string[]>([]);
  const [clicks, setClicks] = useState(0);
  const [phase, setPhase] = useState<'preview' | 'play' | 'won' | 'lost'>(level.preview ? 'preview' : 'play');
  const [left, setLeft] = useState(level.timer ?? 0);
  const [elapsed, setElapsed] = useState(0);
  const [flash, setFlash] = useState<{ kind: 'noise' | 'fact' | 'freeze'; text: string } | null>(null);
  const [frozen, setFrozen] = useState(false);
  const [shuffled, setShuffled] = useState(false);
  const [shuffling, setShuffling] = useState(false);
  const [earned, setEarned] = useState(0);
  const [finalTime, setFinalTime] = useState(0);
  const clock = useRef({ elapsed: 0, left: level.timer ?? 0 });
  useEffect(() => {
    clock.current = { elapsed, left };
  }, [elapsed, left]);
  const wrongRun = useRef(0);
  const busy = useRef(false);
  const cardEls = useRef(new Map<string, HTMLDivElement>());
  const before = useRef<Map<string, DOMRect> | null>(null);
  const pairsTotal = level.pairs.length;
  const pairsDone = matched.length / 2;
  const nextLevel = MM_LEVELS.find((L) => L.n === level.n + 1);

  // preview: all cards face-up, then they flip back
  useEffect(() => {
    if (phase !== 'preview') return;
    const t = window.setTimeout(() => setPhase('play'), (level.preview ?? 0) * 1000);
    return () => window.clearTimeout(t);
  }, [phase, level.preview]);

  // clocks
  useEffect(() => {
    if (phase !== 'play') return;
    const id = window.setInterval(() => {
      setElapsed((e) => e + 1);
      if (level.timer) setLeft((l) => Math.max(0, l - 1));
    }, 1000);
    return () => window.clearInterval(id);
  }, [phase, level.timer]);
  useEffect(() => {
    if (level.timer && phase === 'play' && left <= 0) {
      // the clock ran out — the round ends here
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setPhase('lost');
    }
  }, [left, phase, level.timer]);

  const say = useCallback((kind: 'noise' | 'fact' | 'freeze', text: string, ms: number) => {
    setFlash({ kind, text });
    window.setTimeout(() => setFlash((f) => (f && f.text === text ? null : f)), ms);
  }, []);

  // FLIP animation for the mid-game shuffle
  useLayoutEffect(() => {
    const prev = before.current;
    if (!prev) return;
    before.current = null;
    cardEls.current.forEach((el, id) => {
      const a = prev.get(id);
      if (!a) return;
      const b = el.getBoundingClientRect();
      const dx = a.left - b.left;
      const dy = a.top - b.top;
      if (!dx && !dy) return;
      el.style.transition = 'none';
      el.style.transform = `translate(${dx}px, ${dy}px)`;
      void el.offsetWidth;
      el.style.transition = 'transform 1.4s cubic-bezier(0.65, 0, 0.35, 1)';
      el.style.transform = '';
    });
    const t = window.setTimeout(() => setShuffling(false), 1450);
    return () => window.clearTimeout(t);
  }, [cards]);

  const reshuffle = (done: string[]) => {
    const rects = new Map<string, DOMRect>();
    cardEls.current.forEach((el, id) => rects.set(id, el.getBoundingClientRect()));
    before.current = rects;
    setShuffling(true);
    setCards((cs) => {
      const slots = cs.map((c, i) => (done.includes(c.id) ? -1 : i)).filter((i) => i >= 0);
      const moving = shuffle(slots.map((i) => cs[i]));
      const next = [...cs];
      slots.forEach((slot, k) => (next[slot] = moving[k]));
      return next;
    });
  };

  const wrong = () => {
    wrongRun.current += 1;
    if (level.lockout && wrongRun.current >= 3) {
      wrongRun.current = 0;
      setFrozen(true);
      say('freeze', 'Three misses in a row — cards frozen for 5 seconds.', 5000);
      window.setTimeout(() => setFrozen(false), 5000);
    }
  };

  const click = (c: Card) => {
    if (phase !== 'play' || busy.current || frozen || shuffling) return;
    if (open.includes(c.id) || matched.includes(c.id)) return;
    setClicks((n) => n + 1);

    if (c.kind === 'decoy') {
      busy.current = true;
      setOpen((o) => [...o, c.id]);
      if (level.timer) setLeft((l) => Math.max(0, l - (level.decoyPenalty ?? 5)));
      say('noise', `This is noise. JAAGO volunteers filter signal from distraction. −${level.decoyPenalty ?? 5}s`, 1600);
      wrong();
      window.setTimeout(() => {
        setOpen((o) => o.filter((id) => id !== c.id));
        busy.current = false;
      }, 900);
      return;
    }

    const now = [...open, c.id];
    setOpen(now);
    if (now.length < 2) return;
    busy.current = true;
    const [x, y] = now.map((id) => cards.find((k) => k.id === id)!);
    if (x.pair === y.pair && x.kind !== y.kind) {
      wrongRun.current = 0;
      const done = [...matched, x.id, y.id];
      window.setTimeout(() => {
        setMatched(done);
        setOpen([]);
        busy.current = false;
        if (level.factFlash) {
          const p = level.pairs[x.pair];
          say('fact', `${p.need} → ${p.action}`, 2000);
        }
        if (done.length === pairsTotal * 2) {
          const { elapsed: secs, left: rest } = clock.current;
          setFinalTime(secs);
          setPhase('won');
          setEarned(onClear(level.timer ? rest : null, secs));
        } else if (level.shuffleAfter && !shuffled && done.length / 2 >= level.shuffleAfter) {
          setShuffled(true);
          say('fact', 'The ground shifts — cards are moving!', 1500);
          window.setTimeout(() => reshuffle(done), 350);
        }
      }, 450);
    } else {
      wrong();
      window.setTimeout(() => {
        setOpen([]);
        busy.current = false;
      }, 850);
    }
  };

  const restart = () => onNext(level);
  const lowTime = !!level.timer && phase === 'play' && left <= 20;
  const reveal = pairsDone / pairsTotal;
  const pillarsLit = new Set(matched.map((id) => cards.find((c) => c.id === id)?.pillar));

  return (
    <div className={`mmx tier-${level.tier}${lowTime ? ' is-low' : ''}${frozen ? ' is-frozen' : ''}`}>
      <div className="mmx-hud">
        <button className="mmx-hud__back" onClick={onExit}>
          <ChevronLeft size={15} /> Levels
        </button>
        <div className="mmx-hud__info">
          {phase === 'won' ? 'Congratulations!' : phase === 'lost' ? 'Time’s up' : phase === 'preview' ? 'Remember the positions…' : 'Find the match'}
          <small>
            Level {level.n} · {level.name}
          </small>
        </div>
        <div className="mmx-hud__status">
          clicks: {clicks}, cards: {cards.length - matched.length - (level.decoys ?? 0)}
          {level.timer ? (
            <b className={lowTime ? 'is-low' : ''}>
              <Timer size={13} /> {left}s
            </b>
          ) : null}
        </div>
        <button className="mmx-hud__restart" onClick={restart}>
          <RotateCcw size={13} /> Restart
        </button>
      </div>
      {level.timer ? (
        <div className="mmx-clock" aria-hidden="true">
          <span style={{ width: `${(left / level.timer) * 100}%` }} />
        </div>
      ) : null}

      <div className={`mmx-board${phase === 'preview' ? ' is-preview' : ''}${shuffling ? ' is-shuffling' : ''}`}>
        <div className="mmx-photo" style={{ backgroundImage: `url("${MM_PHOTOS[level.tier]}")`, filter: `grayscale(${1 - reveal}) brightness(${0.55 + reveal * 0.45})` }} aria-hidden="true" />
        <div className="mmx-cards" style={{ ['--cols' as string]: level.cols }}>
          {cards.map((c, i) => {
            const up = phase === 'preview' || phase === 'won' || open.includes(c.id) || matched.includes(c.id);
            const isMatched = matched.includes(c.id);
            const P = c.pillar ? MM_PILLARS[c.pillar] : null;
            return (
              <div
                key={c.id}
                ref={(el) => {
                  if (el) cardEls.current.set(c.id, el);
                  else cardEls.current.delete(c.id);
                }}
                className={`mmx-card${up ? ' is-up' : ''}${isMatched ? ' is-matched' : ''}${c.kind === 'decoy' ? ' is-decoy' : ''}`}
                style={{ ['--c' as string]: P?.color ?? '#ef4444', ['--d' as string]: `${i * 0.12}s` }}
              >
                <button type="button" className="mmx-card__front" onClick={() => click(c)} aria-label={`Card ${i + 1}`} disabled={isMatched}>
                  ?
                </button>
                <div className="mmx-card__back" aria-hidden={!up}>
                  {c.kind === 'decoy' ? (
                    <>
                      <em>⚠️ Noise</em>
                      <span>{c.text}</span>
                    </>
                  ) : (
                    <>
                      <em>
                        {P?.emoji} {c.kind === 'need' ? 'Need' : 'Action'}
                      </em>
                      <span>{c.text}</span>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {flash && (
          <div className={`mmx-flash is-${flash.kind}`} role="status">
            {flash.kind === 'freeze' && <Snowflake size={16} />} {flash.text}
          </div>
        )}

        {phase === 'won' && (
          <div className={`mmx-end${level.n === 10 ? ' is-legend' : ''}`}>
            {level.n === 10 ? <h3 className="mmx-legend">The need is real. The action is yours. JAAGO.</h3> : level.tracker ? <h3>Full bloom — all 8 dimensions of awakening.</h3> : <h3>Level {level.n} cleared</h3>}
            <p>
              {clicks} clicks · {finalTime}s{level.timer ? ` · ${left}s left` : ''}
              {progress.bestTime[level.n] ? ` · best ${Math.min(progress.bestTime[level.n], finalTime)}s` : ''}
            </p>
            <p className="mmx-end__pts">{earned ? `+${earned} learning pts` : 'Today’s bonus for this level is already collected'}</p>
            <div className="mmx-end__actions">
              {nextLevel && canPlayMore && (
                <button className="mdx-btn" onClick={() => onNext(nextLevel)}>
                  Level {nextLevel.n}: {nextLevel.name} <ChevronRight size={15} />
                </button>
              )}
              {nextLevel && !canPlayMore && <span className="mmx-end__wait">That’s today’s 2 levels — Level {nextLevel.n} is ready tomorrow.</span>}
              <button className="mdp-btn-outline" onClick={onExit}>
                All levels
              </button>
            </div>
          </div>
        )}
        {phase === 'lost' && (
          <div className="mmx-end">
            <h3>Time’s up</h3>
            <p>
              {pairsDone}/{pairsTotal} pairs matched. Failed tries don’t use up your daily levels.
            </p>
            <div className="mmx-end__actions">
              <button className="mdx-btn" onClick={restart}>
                <RotateCcw size={15} /> Try again
              </button>
              <button className="mdp-btn-outline" onClick={onExit}>
                All levels
              </button>
            </div>
          </div>
        )}
      </div>

      {level.tracker && (
        <div className="mmx-tracker" aria-label="Pillar tracker">
          {(Object.keys(MM_PILLARS) as PillarKey[]).map((k) => (
            <span key={k} className={pillarsLit.has(k) ? 'is-on' : ''} style={{ ['--c' as string]: MM_PILLARS[k].color }} title={MM_PILLARS[k].label}>
              {MM_PILLARS[k].emoji}
            </span>
          ))}
        </div>
      )}
      <p className="mmx-rule">
        <Brain size={14} /> {level.mechanic}
        {level.decoys ? ` · noise cards cost ${level.decoyPenalty}s` : ''}
        {level.lockout ? ' · 3 misses in a row freeze the board for 5s' : ''}
      </p>
    </div>
  );
}
