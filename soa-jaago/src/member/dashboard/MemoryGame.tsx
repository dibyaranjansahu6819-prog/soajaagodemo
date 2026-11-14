import { useEffect, useRef, useState } from 'react';
import { Brain, Heart, RotateCcw, Play, Target, Trophy } from 'lucide-react';
import { useStored } from './shared';

/**
 * Memory Match — pattern recall.
 * A few tiles light up for a moment; then tap the same tiles from memory.
 * Every cleared level adds one tile (and the board grows), you have 3 lives,
 * and only your own best level is kept — "beat yesterday's you" brings people back.
 */
const LIVES = 3;
const sizeFor = (level: number) => (level <= 3 ? 3 : level <= 7 ? 4 : 5); // 3×3 → 4×4 → 5×5
const countFor = (level: number) => Math.min(level + 2, sizeFor(level) ** 2 - 2);
const showMsFor = (n: number) => 900 + n * 160;

function pickPattern(level: number): number[] {
  const cells = sizeFor(level) ** 2;
  const set = new Set<number>();
  while (set.size < countFor(level)) set.add(Math.floor(Math.random() * cells));
  return [...set];
}

const MILESTONES = [5, 8, 12, 15];

export default function MemoryGame({ onWin }: { onWin: () => void }) {
  const [phase, setPhase] = useState<'ready' | 'show' | 'input' | 'cleared' | 'over'>('ready');
  const [level, setLevel] = useState(1);
  const [lives, setLives] = useState(LIVES);
  const [pattern, setPattern] = useState<number[]>([]);
  const [hits, setHits] = useState<number[]>([]);
  const [miss, setMiss] = useState<number | null>(null);
  const [best, setBest] = useStored<number>('jaago_memory_level', 0);
  const timer = useRef<number | undefined>(undefined);
  const size = sizeFor(level);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  const showLevel = (lv: number) => {
    const p = pickPattern(lv);
    setLevel(lv);
    setPattern(p);
    setHits([]);
    setMiss(null);
    setPhase('show');
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setPhase('input'), showMsFor(p.length));
  };

  const start = () => {
    setLives(LIVES);
    showLevel(1);
  };

  const tap = (i: number) => {
    if (phase !== 'input' || hits.includes(i)) return;
    if (pattern.includes(i)) {
      const next = [...hits, i];
      setHits(next);
      if (next.length === pattern.length) {
        setPhase('cleared');
        if (level > best) setBest(level);
        timer.current = window.setTimeout(() => showLevel(level + 1), 900);
      }
    } else {
      setMiss(i);
      const left = lives - 1;
      setLives(left);
      if (left <= 0) {
        setPhase('over');
        onWin(); // a finished run counts toward today's streak
      } else {
        // replay the same level with a fresh pattern
        timer.current = window.setTimeout(() => showLevel(level), 750);
        setPhase('cleared');
      }
    }
  };

  const goal = Math.max(best + 1, 3);
  const nextMilestone = MILESTONES.find((m) => m > best);

  if (phase === 'ready' || phase === 'over') {
    const reached = phase === 'over' ? level - (hits.length === pattern.length ? 0 : 1) : 0;
    return (
      <div className="pr2 pr2--ready">
        <span className="pr2-badge">
          <Brain size={30} />
        </span>
        {phase === 'over' ? (
          <>
            <strong className="pr2-big">Level {Math.max(1, reached)}</strong>
            <p>{reached >= best && reached > 0 ? 'A new personal best!' : `Your best is level ${best}.`} Come back tomorrow and beat it.</p>
          </>
        ) : (
          <p>Tiles light up for a moment. Tap the same tiles from memory. Each level adds one more tile — you have {LIVES} lives.</p>
        )}
        <div className="pr2-goals">
          <span>
            <Target size={14} /> Today’s goal: level {goal}
          </span>
          {nextMilestone && (
            <span>
              <Trophy size={14} /> Next badge at level {nextMilestone}
            </span>
          )}
        </div>
        <button className="mdx-btn" onClick={start}>
          {phase === 'over' ? <RotateCcw size={15} /> : <Play size={15} />} {phase === 'over' ? 'Play again' : 'Start'}
        </button>
        {best > 0 && <small>Personal best: level {best}</small>}
      </div>
    );
  }

  return (
    <div className="pr2">
      <div className="pr2-top">
        <span>Level {level}</span>
        <span className="pr2-lives" aria-label={`${lives} lives left`}>
          {Array.from({ length: LIVES }, (_, k) => (
            <Heart key={k} size={16} className={k < lives ? 'is-on' : ''} />
          ))}
        </span>
        <span className="pr2-hint">{phase === 'show' ? 'Watch…' : phase === 'input' ? `Tap ${pattern.length - hits.length} more` : hits.length === pattern.length ? 'Perfect!' : 'Oops — new pattern'}</span>
      </div>
      <div className={`pr2-grid is-${phase}`} style={{ gridTemplateColumns: `repeat(${size}, 1fr)` }} role="grid" aria-label="Memory pattern">
        {Array.from({ length: size * size }, (_, i) => {
          const lit = (phase === 'show' && pattern.includes(i)) || hits.includes(i);
          return (
            <button
              key={`${level}-${i}`}
              type="button"
              className={`pr2-cell${lit ? ' is-lit' : ''}${miss === i ? ' is-miss' : ''}`}
              onClick={() => tap(i)}
              disabled={phase !== 'input'}
              aria-label={`Tile ${i + 1}`}
            />
          );
        })}
      </div>
    </div>
  );
}
