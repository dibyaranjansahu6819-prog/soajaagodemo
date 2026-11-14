import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import {
  ListChecks, CircleCheck, Circle, Target, HandHeart, MapPin, Clock, Users, ArrowLeft, Info, Delete, Check, Send,
  Puzzle, Calculator, Lightbulb, Timer, RotateCcw, Eye, Sparkles, ArrowRight, BookMarked, Flame, Brain, Trophy, ChevronLeft, ChevronRight,
} from 'lucide-react';
import MemoryGame from './MemoryGame';
import OwlCoach from '../../components/ui/OwlCoach';
import FieldLibrary from './FieldLibrary';
import { FIELD_MANUALS } from '../fieldManuals';
import { DAILY_QUIZ, readDaily, markDaily, makeSprintQuestion, riddleOfDay, normalizeAnswer, readStreakDays, recordStreak, streakLength } from '../memberGames';
import type { SprintQ } from '../memberGames';
import { SKILL_BITES, LEARNING_PATHS, CHALLENGES, COMMITMENTS, CAUSE_SPOTLIGHT } from '../memberImpact';
import { useStored } from './shared';
import type { DashCtx } from './shared';

type Spot = 'quiz' | 'riddle' | 'sprint' | 'memory' | 'learn' | 'library' | 'act';

const QUIZ_THEME = 'Everyday awareness';

/** Math Sprint benchmark (correct answers in 60 s). */
export function sprintRating(n: number): { label: string; emoji: string } | null {
  if (!n) return null;
  if (n >= 20) return { label: 'Outstanding', emoji: '🏆' };
  if (n >= 12) return { label: 'Excellent', emoji: '🔥' };
  return { label: 'Good', emoji: '👍' };
}

const readNum = (k: string) => {
  try {
    return Number(JSON.parse(localStorage.getItem(k) || '0')) || 0;
  } catch {
    return 0;
  }
};
const readList = (k: string): string[] => {
  try {
    return JSON.parse(localStorage.getItem(k) || '[]');
  } catch {
    return [];
  }
};

/**
 * Learn & Act — seven tiles. Each has a daily streak (top-left), an ⓘ with its benefit,
 * and a corner badge (bottom-right) showing progress or a hint.
 */
export default function LearnTab({ ctx }: { ctx: DashCtx }) {
  const [open, setOpen] = useState<Spot | null>(null);
  const [daily, setDaily] = useState(readDaily);
  const [streaks, setStreaks] = useState(readStreakDays);
  const sprintBest = readNum('jaago_sprint_best');
  const memBest = readNum('jaago_memory_level');
  const bitesRead = readList('jaago_skillbites_read').length;
  const manualsRead = readList('jaago_manuals_read').length;
  const actions = [...CHALLENGES, ...COMMITMENTS];
  const taken = actions.filter((c) => ctx.hasActivity(c.id)).length;
  const pct = (a: number, b: number) => `${Math.round((a / Math.max(1, b)) * 100)}%`;

  const mark = (k: Spot) => setStreaks(recordStreak(k));
  const done = (k: 'quiz' | 'riddle') => {
    setDaily(markDaily(k));
    mark(k);
  };
  const openLeaderboard = () => {
    ctx.go('impact');
    window.setTimeout(() => document.getElementById('mdp-leaderboard')?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 450);
  };
  const rating = sprintRating(sprintBest);

  const TILES: { key: Spot; title: string; status: string; icon: LucideIcon; tint: string; done?: boolean; benefit: string; corner: ReactNode }[] = [
    {
      key: 'quiz', title: 'Daily Quiz', status: daily.quiz ? 'Done today' : `${DAILY_QUIZ.length} questions`, icon: ListChecks, tint: '#2563eb', done: daily.quiz,
      benefit: 'Two minutes of facts you can actually use on the ground — causes, health and civic sense.',
      corner: <span className="mdp-corner is-text">Theme: {QUIZ_THEME}</span>,
    },
    {
      key: 'riddle', title: 'Riddle of the Day', status: daily.riddle ? 'Solved today' : 'New riddle', icon: Puzzle, tint: '#7c3aed', done: daily.riddle,
      benefit: 'Warms up lateral thinking; every answer links back to a JAAGO cause.',
      corner: (
        <span className="mdp-corner is-bulb" aria-hidden="true">
          <Lightbulb size={20} />
        </span>
      ),
    },
    {
      key: 'sprint', title: 'Math Sprint', status: sprintBest ? `Best: ${sprintBest} in 60 s` : '60-second sprint', icon: Calculator, tint: '#ea580c',
      benefit: 'Sharpens mental maths — handy when tutoring basti kids, counting donations or splitting supplies.',
      corner: <span className="mdp-corner is-text">{rating ? `${rating.emoji} ${rating.label}` : 'Not rated yet'}</span>,
    },
    {
      key: 'memory', title: 'Memory Match', status: memBest ? `Best: level ${memBest}` : 'Pattern recall', icon: Brain, tint: '#db2777',
      benefit: 'Trains focus and short-term memory with a pattern that grows every level.',
      corner: (
        <span className="mdp-corner is-icon" aria-hidden="true">
          <Brain size={18} />
        </span>
      ),
    },
    {
      key: 'learn', title: 'Skill Bites', status: `${bitesRead}/${SKILL_BITES.length} learned`, icon: Lightbulb, tint: '#0891b2',
      benefit: '3-minute field skills that make your next mission safer and smoother.',
      corner: <span className="mdp-corner is-pct">{pct(bitesRead, SKILL_BITES.length)}</span>,
    },
    {
      key: 'library', title: 'Field Library', status: `${FIELD_MANUALS.length} volunteer manuals`, icon: BookMarked, tint: '#b45309',
      benefit: 'Read-before-you-go manuals for blood drives, relief work, first aid and more.',
      corner: <span className="mdp-corner is-pct">{pct(manualsRead, FIELD_MANUALS.length)}</span>,
    },
    {
      key: 'act', title: 'Take Action', status: taken ? `${taken} active` : 'Pledges & commitments', icon: HandHeart, tint: '#16a34a',
      benefit: 'Turns learning into real work — pledges and commitments that earn verified points.',
      corner: <span className="mdp-corner is-pct">{pct(taken, actions.length)}</span>,
    },
  ];

  const tile = TILES.find((t) => t.key === open);

  if (open && tile) {
    return (
      <div className="mdp-learn">
        <div className="mdp-spot__bar" style={{ ['--tint' as string]: tile.tint }}>
          <button className="mdp-spot__back" onClick={() => setOpen(null)}>
            <ArrowLeft size={16} /> All
          </button>
          <span className="mdp-spot__title">
            <tile.icon size={18} /> {tile.title}
          </span>
        </div>
        <section className="mdp-card mdp-spot__panel">
          {open === 'quiz' && <QuizCard onDone={() => done('quiz')} />}
          {open === 'riddle' && <RiddleCard solvedToday={Boolean(daily.riddle)} onSolved={() => done('riddle')} />}
          {open === 'sprint' && <MathSprint onDone={() => mark('sprint')} />}
          {open === 'memory' && <MemoryGame onWin={() => mark('memory')} />}
          {open === 'library' && <FieldLibrary onRead={() => mark('library')} />}
          {open === 'learn' && (
            <>
              <SkillBites onLearn={() => mark('learn')} />
              <LearningPaths />
            </>
          )}
          {open === 'act' && <TakeAction ctx={ctx} onAct={() => mark('act')} />}
        </section>
      </div>
    );
  }

  return (
    <div className="mdp-learn">
      <div className="mdp-tiles">
        {TILES.map((t) => {
          const n = streakLength(streaks[t.key]);
          return (
            <article key={t.key} className={`mdp-tile${t.done ? ' is-done' : ''}`} style={{ ['--tint' as string]: t.tint }}>
              <button className="mdp-tile__hit" onClick={() => setOpen(t.key)} aria-label={`Open ${t.title}`} />
              <span className={`mdp-tile__streak${n ? ' is-on' : ''}`} title={n ? `${n}-day streak` : 'Start a streak today'}>
                <Flame size={13} /> {n}
              </span>
              <span className="mdp-tile__icon">
                <t.icon size={26} />
              </span>
              <span className="mdp-tile__title">
                <strong>{t.title}</strong>
                <span className="mdp-tip">
                  <button type="button" className="mdp-tip__btn" aria-label={`What ${t.title} helps with`}>
                    <Info size={14} />
                  </button>
                  <span className="mdp-tip__bubble" role="tooltip">
                    {t.benefit}
                  </span>
                </span>
              </span>
              <small>
                {t.done && <CircleCheck size={13} />} {t.status}
              </small>
              {t.corner}
            </article>
          );
        })}
      </div>

      <button type="button" className="mdp-boardlink" onClick={openLeaderboard}>
        <Trophy size={15} /> <span>Check the leaderboard and your rank</span> <ArrowRight size={14} />
      </button>

      {/* One fact a day, tied to a real action */}
      <section className="mdp-spotlight mdp-spotlight--compact">
        <img src={CAUSE_SPOTLIGHT.image} alt="" loading="lazy" />
        <div className="mdp-spotlight__body">
          <span className="mdp-eyebrow">
            <Lightbulb size={13} /> Did you know? · {CAUSE_SPOTLIGHT.pillar}
          </span>
          <p>{CAUSE_SPOTLIGHT.fact}</p>
          <div className="mdp-spotlight__act">
            <span>
              <HandHeart size={15} /> {CAUSE_SPOTLIGHT.action}
            </span>
            <button className="mdx-btn" onClick={() => ctx.go('opportunities', 'volunteer')}>
              Take action <ArrowRight size={15} />
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}

/* ── Daily quiz — explanation after every answer ── */
function QuizCard({ onDone }: { onDone: () => void }) {
  const [i, setI] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [correct, setCorrect] = useState(0);
  const [finished, setFinished] = useState(false);
  const q = DAILY_QUIZ[i];

  const [answered, setAnswered] = useState(0); // the owl ruffles each time you answer
  const pick = (idx: number) => {
    if (picked !== null) return;
    setPicked(idx);
    setAnswered((n) => n + 1);
    if (idx === q.answer) setCorrect((c) => c + 1);
  };
  const next = () => {
    if (i + 1 < DAILY_QUIZ.length) {
      setI(i + 1);
      setPicked(null);
    } else {
      setFinished(true);
      onDone();
    }
  };
  const restart = () => {
    setI(0);
    setPicked(null);
    setCorrect(0);
    setFinished(false);
  };

  if (finished) {
    return (
      <div className="mdp-quiz__result">
        <strong>
          {correct}/{DAILY_QUIZ.length}
        </strong>
        <p>{correct >= 4 ? 'Well informed! Share one fact you learned with a friend today.' : 'Good start — each explanation is worth remembering.'}</p>
        <button className="mdp-link" onClick={restart}>
          <RotateCcw size={14} /> Review again
        </button>
      </div>
    );
  }

  const say =
    picked === null
      ? i === 0
        ? 'Hoo! Take your time — I’m watching.'
        : 'Next one. Think it through…'
      : picked === q.answer
        ? 'Hoo-ray! That’s right.'
        : 'Hoo… not quite. Read why below.';

  return (
    <div className="mdp-quiz">
      <OwlCoach height={230} nudge={answered} say={say} label="Quiz coach" />
      <div className="mdx-quiz__progress">
        {DAILY_QUIZ.map((_, k) => (
          <span key={k} className={k < i ? 'is-past' : k === i ? 'is-now' : ''} />
        ))}
      </div>
      <p className="mdx-quiz__q">{q.q}</p>
      <div className="mdx-quiz__opts">
        {q.options.map((o, k) => {
          const state = picked === null ? '' : k === q.answer ? 'is-right' : k === picked ? 'is-wrong' : 'is-dim';
          return (
            <button key={o} className={state} onClick={() => pick(k)} disabled={picked !== null}>
              {o}
            </button>
          );
        })}
      </div>
      {picked !== null && (
        <div className="mdx-quiz__why">
          <p>
            <b>Why:</b> {q.why}
          </p>
          <button className="mdx-btn" onClick={next}>
            {i + 1 < DAILY_QUIZ.length ? 'Next question' : 'Finish'}
          </button>
        </div>
      )}
    </div>
  );
}

/* ── Riddle of the Day — type a guess, take a hint, or reveal ── */
function RiddleCard({ solvedToday, onSolved }: { solvedToday: boolean; onSolved: () => void }) {
  const { riddle } = riddleOfDay();
  const [guess, setGuess] = useState('');
  const [state, setState] = useState<'idle' | 'wrong' | 'right' | 'revealed'>(solvedToday ? 'right' : 'idle');
  const [hint, setHint] = useState(false);
  const [tries, setTries] = useState(0);

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const g = normalizeAnswer(guess);
    if (!g) return;
    if (riddle.answers.some((a) => g === a || g.split(' ').includes(a))) {
      setState('right');
      onSolved();
    } else {
      setState('wrong');
      setTries((t) => t + 1);
    }
  };

  const finished = state === 'right' || state === 'revealed';
  return (
    <div className="mdp-riddle">
      <p className="mdp-riddle__q">“{riddle.q}”</p>
      {finished ? (
        <div className={`mdp-riddle__answer${state === 'right' ? ' is-right' : ''}`}>
          {state === 'right' ? <CircleCheck size={20} /> : <Eye size={20} />}
          <div>
            <strong>{state === 'right' ? 'You got it!' : 'The answer'}</strong>
            <span>{riddle.reveal}</span>
          </div>
        </div>
      ) : (
        <>
          <form className={`mdp-riddle__form${state === 'wrong' ? ' is-wrong' : ''}`} onSubmit={submit} key={tries}>
            <input value={guess} onChange={(e) => setGuess(e.target.value)} placeholder="Type your answer…" aria-label="Your answer" autoFocus />
            <button className="mdx-btn">Check</button>
          </form>
          {state === 'wrong' && <p className="mdp-riddle__nope">Not quite — try again{tries >= 2 ? ' or take a hint' : ''}.</p>}
          {hint && (
            <p className="mdp-riddle__hint">
              <Sparkles size={14} /> {riddle.hint}
            </p>
          )}
          <div className="mdp-riddle__tools">
            {!hint && (
              <button className="mdp-link" onClick={() => setHint(true)}>
                <Lightbulb size={14} /> Hint
              </button>
            )}
            {tries >= 1 && (
              <button className="mdp-link" onClick={() => setState('revealed')}>
                <Eye size={14} /> Show answer
              </button>
            )}
          </div>
        </>
      )}
      <p className="mdp-riddle__foot">A new riddle every day.</p>
    </div>
  );
}

/* ── Math Sprint — a calculator: type or tap the answer; a wrong answer stays until it's right ── */
const SPRINT_SECONDS = 60;
const OPS: Record<string, { name: string; tips: string[] }> = {
  '+': { name: 'Addition', tips: ['Round and adjust: 48 + 27 → 50 + 27 − 2 = 75.', 'Add tens first, then units: 36 + 45 → 70 + 11.'] },
  '−': { name: 'Subtraction', tips: ['Count up from the smaller number: 82 − 57 → 57→60 (3) →82 (22) = 25.', 'Subtract a round number, then add back: 74 − 19 → 74 − 20 + 1.'] },
  '×': { name: 'Multiplication', tips: ['× 5: halve the number, then × 10 (18 × 5 = 9 × 10).', '× 9: × 10 then subtract once (7 × 9 = 70 − 7).', '× 4: double, then double again.'] },
  '÷': { name: 'Division', tips: ['Think multiplication backwards: 56 ÷ 7 → 7 × ? = 56.', '÷ 5: double it, then ÷ 10 (65 ÷ 5 = 130 ÷ 10).'] },
};
const opOf = (q: SprintQ) => (q.text.includes('×') ? '×' : q.text.includes('÷') ? '÷' : q.text.includes('−') ? '−' : '+');

function MathSprint({ onDone }: { onDone: () => void }) {
  const [phase, setPhase] = useState<'ready' | 'run' | 'done'>('ready');
  const [left, setLeft] = useState(SPRINT_SECONDS);
  const [score, setScore] = useState(0);
  const [tries, setTries] = useState(0);
  const [q, setQ] = useState<SprintQ>(() => makeSprintQuestion(0));
  const [val, setVal] = useState('');
  const [flash, setFlash] = useState<'ok' | 'no' | null>(null);
  const [best, setBest] = useStored<number>('jaago_sprint_best', 0);
  const boxRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (phase !== 'run') return;
    const id = window.setInterval(() => {
      setLeft((l) => {
        if (l <= 1) {
          window.clearInterval(id);
          setPhase('done');
          return 0;
        }
        return l - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [phase]);

  useEffect(() => {
    if (phase !== 'done') return;
    if (score > best) setBest(score);
    onDone();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);

  const start = () => {
    setScore(0);
    setTries(0);
    setLeft(SPRINT_SECONDS);
    setQ(makeSprintQuestion(0));
    setVal('');
    setPhase('run');
    window.setTimeout(() => boxRef.current?.focus(), 30);
  };

  const check = () => {
    if (val === '' || phase !== 'run') return;
    setTries((t) => t + 1);
    if (Number(val) === q.answer) {
      const next = score + 1;
      setScore(next);
      setFlash('ok');
      window.setTimeout(() => setFlash(null), 320);
      setQ(makeSprintQuestion(Math.floor(next / 3)));
      setVal('');
    } else {
      // wrong: stay on this question until it is right
      setFlash('no');
      window.setTimeout(() => setFlash(null), 420);
      setVal('');
    }
  };
  const press = (k: string) => {
    if (phase !== 'run') return;
    if (k === 'del') setVal((v) => v.slice(0, -1));
    else if (k === 'ok') check();
    else setVal((v) => (v.length < 5 ? v + k : v));
  };
  const onKey = (e: React.KeyboardEvent) => {
    if (/^\d$/.test(e.key)) press(e.key);
    else if (e.key === 'Backspace') press('del');
    else if (e.key === 'Enter') press('ok');
    else return;
    e.preventDefault();
  };

  const op = opOf(q);
  const rating = sprintRating(phase === 'done' ? score : best);

  if (phase !== 'run') {
    return (
      <div className="ms ms--ready">
        <span className="ms-badge">
          <Calculator size={28} />
        </span>
        {phase === 'done' ? (
          <>
            <strong className="ms-big">{score}</strong>
            <p>
              correct in 60 s · accuracy {tries ? Math.round((score / tries) * 100) : 0}%{' '}
              {rating && (
                <b>
                  {rating.emoji} {rating.label}
                </b>
              )}
            </p>
            <p className="ms-sub">{score > 0 && score >= best ? 'A new personal best!' : `Your best is ${best}.`}</p>
          </>
        ) : (
          <p>
            Answer as many as you can in {SPRINT_SECONDS} seconds. Type with your keyboard or tap the keypad. A wrong answer stays until you get it right.
          </p>
        )}
        <div className="ms-scale">
          <span>👍 Good: 1–11</span>
          <span>🔥 Excellent: 12–19</span>
          <span>🏆 Outstanding: 20+</span>
        </div>
        <button className="mdx-btn" onClick={start}>
          {phase === 'done' ? <RotateCcw size={15} /> : <Timer size={15} />} {phase === 'done' ? 'Go again' : 'Start sprint'}
        </button>
      </div>
    );
  }

  return (
    <div className="ms">
      <div className="ms-calc" ref={boxRef} tabIndex={0} onKeyDown={onKey} aria-label="Math sprint calculator — type digits, Enter to check">
        <div className="ms-top">
          <span className={left <= 10 ? 'is-low' : ''}>
            <Timer size={14} /> {left}s
          </span>
          <span>
            <CircleCheck size={14} /> {score}
          </span>
        </div>
        <div className="ms-meter">
          <span style={{ width: `${(left / SPRINT_SECONDS) * 100}%` }} />
        </div>
        <div className={`ms-screen${flash ? ` is-${flash}` : ''}`}>
          <span className="ms-expr">{q.text} =</span>
          <span className="ms-val">{val || '?'}</span>
          {flash === 'ok' && (
            <span className="ms-tick" aria-hidden="true">
              <Check size={22} strokeWidth={3} />
            </span>
          )}
        </div>
        <div className="ms-keys">
          {['7', '8', '9', '4', '5', '6', '1', '2', '3', 'del', '0', 'ok'].map((k) => (
            <button key={k} type="button" className={`ms-key${k === 'ok' ? ' is-ok' : k === 'del' ? ' is-del' : ''}`} onClick={() => press(k)} aria-label={k === 'del' ? 'Delete' : k === 'ok' ? 'Check answer' : k}>
              {k === 'del' ? <Delete size={18} /> : k === 'ok' ? <Check size={20} /> : k}
            </button>
          ))}
        </div>
      </div>

      <aside className="ms-tips">
        <span className="ms-tips__eyebrow">
          <Brain size={14} /> Brain mantra · {OPS[op].name}
        </span>
        <ul>
          {OPS[op].tips.map((t) => (
            <li key={t}>{t}</li>
          ))}
        </ul>
        <details>
          <summary>All mantras</summary>
          {Object.entries(OPS).map(([sym, o]) => (
            <div key={sym}>
              <b>
                {sym} {o.name}
              </b>
              <ul>
                {o.tips.map((t) => (
                  <li key={t}>{t}</li>
                ))}
              </ul>
            </div>
          ))}
        </details>
      </aside>
    </div>
  );
}

/* ── Skill Bites — step-through cards with a quick check at the end ── */
const BITE_CHECKS: Record<string, { q: string; options: string[]; answer: number }> = {
  sb1: { q: 'Where should a first-aid station go?', options: ['Far from the crowd, in the sun', 'In shade, near water and the entrance'], answer: 1 },
  sb2: { q: 'How should you group a mixed-age class?', options: ['By level', 'By age'], answer: 0 },
  sb3: { q: 'How wide should a sapling pit be?', options: ['Same size as the root ball', 'About twice the root ball'], answer: 1 },
  sb4: { q: 'What comes first when talking about addiction?', options: ['Listening without blame', 'Explaining the risks'], answer: 0 },
};

function SkillBites({ onLearn }: { onLearn: () => void }) {
  const [pick, setPick] = useState(SKILL_BITES[0].id);
  const [step, setStep] = useState(0);
  const [answer, setAnswer] = useState<number | null>(null);
  const [read, setRead] = useStored<string[]>('jaago_skillbites_read', []);
  const b = SKILL_BITES.find((x) => x.id === pick)!;
  const check = BITE_CHECKS[b.id];
  const total = b.points.length + (check ? 1 : 0);
  const onCheck = step === b.points.length;
  const learned = read.includes(b.id);

  const choose = (id: string) => {
    setPick(id);
    setStep(0);
    setAnswer(null);
  };
  const answerCheck = (i: number) => {
    setAnswer(i);
    if (check && i === check.answer && !learned) {
      setRead((r) => [...r, b.id]);
      onLearn();
    }
  };

  return (
    <div className="sb">
      <div className="sb-chips" role="tablist" aria-label="Skill bites">
        {SKILL_BITES.map((x) => (
          <button key={x.id} role="tab" aria-selected={x.id === pick} className={`${x.id === pick ? 'is-on' : ''}${read.includes(x.id) ? ' is-done' : ''}`} onClick={() => choose(x.id)}>
            {read.includes(x.id) ? <CircleCheck size={14} /> : <Lightbulb size={14} />} {x.title}
          </button>
        ))}
      </div>

      <article className="sb-card" key={`${b.id}-${step}`}>
        <header>
          <span>
            {b.pillar} · {b.minutes} min
          </span>
          <span>
            {Math.min(step + 1, total)}/{total}
          </span>
        </header>
        <div className="sb-progress">
          {Array.from({ length: total }, (_, k) => (
            <i key={k} className={k <= step ? 'is-on' : ''} />
          ))}
        </div>
        {!onCheck ? (
          <>
            <small className="sb-step">Step {step + 1}</small>
            <p className="sb-text">{b.points[step]}</p>
          </>
        ) : (
          <>
            <small className="sb-step">Quick check</small>
            <p className="sb-text">{check.q}</p>
            <div className="sb-opts">
              {check.options.map((o, i) => (
                <button key={o} className={answer === null ? '' : i === check.answer ? 'is-right' : i === answer ? 'is-wrong' : ''} onClick={() => answerCheck(i)} disabled={answer !== null && answer === check.answer}>
                  {o}
                </button>
              ))}
            </div>
            {answer !== null && <p className={`sb-result${answer === check.answer ? ' is-ok' : ''}`}>{answer === check.answer ? 'Learned ✓ — added to your Skill Bites.' : 'Not quite — try the other one.'}</p>}
          </>
        )}
        <footer>
          <button className="mdp-link" onClick={() => setStep((s) => Math.max(0, s - 1))} disabled={step === 0}>
            <ChevronLeft size={15} /> Back
          </button>
          {!onCheck && (
            <button className="mdx-btn" onClick={() => setStep((s) => s + 1)}>
              {step + 1 === b.points.length ? 'Quick check' : 'Next step'} <ChevronRight size={15} />
            </button>
          )}
        </footer>
      </article>
    </div>
  );
}

/* ── Cause-based learning paths ── */
function LearningPaths() {
  const [done, setDone] = useStored<Record<string, number[]>>('jaago_learning_paths', {});
  const toggle = (pid: string, idx: number) =>
    setDone((d) => {
      const cur = d[pid] ?? [];
      return { ...d, [pid]: cur.includes(idx) ? cur.filter((x) => x !== idx) : [...cur, idx] };
    });
  return (
    <div className="mdp-paths mdp-spot__gap">
      {LEARNING_PATHS.map((p) => {
        const n = (done[p.id] ?? []).length;
        const pct = Math.round((n / p.lessons.length) * 100);
        return (
          <article key={p.id} className="mdp-path" style={{ ['--tint' as string]: p.color }}>
            <header>
              <span className="mdx-pill">{p.cause}</span>
              <span className="mdp-path__pct">{pct}%</span>
            </header>
            <h3>{p.title}</h3>
            <div className="mdx-meter mdx-meter--thin">
              <span style={{ width: `${pct}%` }} />
            </div>
            <ul>
              {p.lessons.map((l, k) => {
                const on = (done[p.id] ?? []).includes(k);
                return (
                  <li key={l}>
                    <button className={on ? 'is-on' : ''} onClick={() => toggle(p.id, k)} aria-pressed={on}>
                      {on ? <CircleCheck size={15} /> : <Circle size={15} />} {l}
                    </button>
                  </li>
                );
              })}
            </ul>
          </article>
        );
      })}
    </div>
  );
}


/* ── Take Action — pledges with a progress tracker, commitments with live spots ── */
const PLEDGE_STEPS = ['Pledge taken', 'Doing it', 'Proof sent', 'Verified'];

function TakeAction({ ctx, onAct }: { ctx: DashCtx; onAct: () => void }) {
  return (
    <div className="ta">
      <h3 className="ta-head">
        <Target size={16} /> Pledges <small>Personal challenges, verified with proof</small>
      </h3>
      <div className="ta-grid">
        {CHALLENGES.map((c) => {
          const act = ctx.hasActivity(c.id);
          const stage = !act ? -1 : act.status === 'upcoming' ? 1 : act.status === 'pending' ? 2 : 3;
          return (
            <article key={c.id} className={`ta-card${stage >= 0 ? ' is-on' : ''}`}>
              <span className="ta-cause">{c.cause}</span>
              <strong>{c.title}</strong>
              <small>
                <Clock size={12} /> {c.days} days · {c.proof}
              </small>
              <ol className="ta-steps" aria-label="Progress">
                {PLEDGE_STEPS.map((s, i) => (
                  <li key={s} className={i <= stage ? 'is-done' : i === stage + 1 ? 'is-next' : ''}>
                    <i>{i <= stage ? <Check size={11} strokeWidth={3} /> : i + 1}</i>
                    <span>{s}</span>
                  </li>
                ))}
              </ol>
              {stage < 0 ? (
                <button
                  className="mdx-btn"
                  onClick={() => {
                    ctx.addActivity({ refId: c.id, kind: 'challenge', title: c.title, when: `${c.days}-day pledge`, status: 'upcoming' });
                    ctx.notify('Pledge taken', `Submit your proof within ${c.days} days.`);
                    onAct();
                  }}
                >
                  <Sparkles size={15} /> Take the pledge
                </button>
              ) : stage === 1 ? (
                <button
                  className="mdx-btn"
                  onClick={() => {
                    ctx.updateActivity(c.id, { status: 'pending', detail: 'Proof submitted' });
                    ctx.notify('Proof submitted', 'A coordinator will verify it shortly.');
                    onAct();
                  }}
                >
                  <Send size={15} /> Send my proof
                </button>
              ) : (
                <span className="mdp-status is-pending">Waiting for a coordinator</span>
              )}
            </article>
          );
        })}
      </div>

      <h3 className="ta-head">
        <HandHeart size={16} /> Commitments <small>Concrete slots people are counting on</small>
      </h3>
      <div className="ta-grid">
        {COMMITMENTS.map((c) => {
          const act = ctx.hasActivity(c.id);
          const total = c.spots + 4; // demo: a few spots already filled
          const filled = total - c.spots + (act ? 1 : 0);
          return (
            <article key={c.id} className={`ta-card${act ? ' is-on' : ''}`}>
              <strong>{c.title}</strong>
              <small>
                <Clock size={12} /> {c.when} · <MapPin size={12} /> {c.where}
              </small>
              <div className="ta-spots">
                <div>
                  <Users size={13} /> {total - filled} of {total} spots left
                </div>
                <span>
                  <i style={{ width: `${(filled / total) * 100}%` }} />
                </span>
              </div>
              <button
                className={act ? 'mdp-btn-outline is-on' : 'mdx-btn'}
                onClick={() => {
                  if (act) ctx.removeActivity(c.id);
                  else {
                    ctx.addActivity({ refId: c.id, kind: 'commitment', title: c.title, when: `${c.when} · ${c.where}`, status: 'upcoming' });
                    ctx.notify('Commitment added', 'It now shows on your Home.');
                    onAct();
                  }
                }}
              >
                {act ? (
                  <>
                    <CircleCheck size={15} /> I’m in — tap to leave
                  </>
                ) : (
                  <>
                    <HandHeart size={15} /> I’ll do it
                  </>
                )}
              </button>
            </article>
          );
        })}
      </div>
    </div>
  );
}
