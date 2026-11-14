import { useEffect, useRef, useState } from 'react';
import type { LucideIcon } from 'lucide-react';
import {
  ListChecks, BookOpen, CircleCheck, Circle, ChevronDown, Target, HandHeart, MapPin, Clock, Users, ArrowLeft,
  Puzzle, Calculator, Lightbulb, Timer, RotateCcw, Eye, Sparkles, ArrowRight, BookMarked, Flame, Brain, Trophy,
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

/**
 * Learn & Act — seven tiles, each with its own daily streak. Each shows only its name and today's status;
 * clicking one opens it. No ranks or scores against other members:
 * points still come only from verified real-world action.
 */
export default function LearnTab({ ctx }: { ctx: DashCtx }) {
  const [open, setOpen] = useState<Spot | null>(null);
  const [daily, setDaily] = useState(readDaily);
  // personal bests are written by the games themselves — read them fresh on every render
  const readNum = (k: string) => {
    try {
      return Number(JSON.parse(localStorage.getItem(k) || '0')) || 0;
    } catch {
      return 0;
    }
  };
  const best = readNum('jaago_sprint_best');
  const [read] = useStored<string[]>('jaago_skillbites_read', []);
  const accepted = [...CHALLENGES, ...COMMITMENTS].filter((c) => ctx.hasActivity(c.id)).length;
  const [streaks, setStreaks] = useState(readStreakDays);
  const memBest = readNum('jaago_memory_best');
  /** Count today toward this activity's streak. */
  const mark = (k: Spot) => setStreaks(recordStreak(k));
  const done = (k: 'quiz' | 'riddle') => {
    setDaily(markDaily(k));
    mark(k);
  };
  const openLeaderboard = () => {
    ctx.go('impact');
    window.setTimeout(() => document.getElementById('mdp-leaderboard')?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 450);
  };

  const TILES: { key: Spot; title: string; status: string; icon: LucideIcon; tint: string; done?: boolean }[] = [
    { key: 'quiz', title: 'Daily Quiz', status: daily.quiz ? 'Done today' : `${DAILY_QUIZ.length} questions`, icon: ListChecks, tint: '#2563eb', done: daily.quiz },
    { key: 'riddle', title: 'Riddle of the Day', status: daily.riddle ? 'Solved today' : 'New riddle', icon: Puzzle, tint: '#7c3aed', done: daily.riddle },
    { key: 'sprint', title: 'Math Sprint', status: best ? `Your best: ${best}` : '60 seconds', icon: Calculator, tint: '#ea580c' },
    { key: 'memory', title: 'Memory Match', status: memBest ? `Best: ${memBest} moves` : '8 pillar pairs', icon: Brain, tint: '#db2777' },
    { key: 'learn', title: 'Skill Bites', status: `${read.length}/${SKILL_BITES.length} learned`, icon: Lightbulb, tint: '#0891b2' },
    { key: 'library', title: 'Field Library', status: `${FIELD_MANUALS.length} volunteer manuals`, icon: BookMarked, tint: '#b45309' },
    { key: 'act', title: 'Take Action', status: accepted ? `${accepted} active` : 'Pledges & commitments', icon: HandHeart, tint: '#16a34a' },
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
          {open === 'act' && (
            <>
              <Challenges ctx={ctx} onAct={() => mark('act')} />
              <Commitments ctx={ctx} onAct={() => mark('act')} />
            </>
          )}
        </section>
      </div>
    );
  }

  return (
    <div className="mdp-learn">
      <div className="mdp-tiles">
        {TILES.map((t) => (
          <button key={t.key} className={`mdp-tile${t.done ? ' is-done' : ''}`} style={{ ['--tint' as string]: t.tint }} onClick={() => setOpen(t.key)}>
            {(() => {
              const n = streakLength(streaks[t.key]);
              return (
                <span className={`mdp-tile__streak${n ? ' is-on' : ''}`} title={n ? `${n}-day streak` : 'Start a streak today'}>
                  <Flame size={13} /> {n}
                </span>
              );
            })()}
            <span className="mdp-tile__icon">
              <t.icon size={26} />
            </span>
            <strong>{t.title}</strong>
            <small>
              {t.done && <CircleCheck size={13} />} {t.status}
            </small>
          </button>
        ))}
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

/* ── Math Sprint — 60 seconds of mental maths. Only your own best is kept. ── */
const SPRINT_SECONDS = 60;
function MathSprint({ onDone }: { onDone: () => void }) {
  const [phase, setPhase] = useState<'ready' | 'run' | 'done'>('ready');
  const [left, setLeft] = useState(SPRINT_SECONDS);
  const [score, setScore] = useState(0);
  const [q, setQ] = useState<SprintQ>(() => makeSprintQuestion(0));
  const [val, setVal] = useState('');
  const [flash, setFlash] = useState<'ok' | 'no' | null>(null);
  const [best, setBest] = useStored<number>('jaago_sprint_best', 0);
  const inputRef = useRef<HTMLInputElement>(null);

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
    if (phase === 'done' && score > best) setBest(score);
    if (phase === 'done') onDone();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);

  const start = () => {
    setScore(0);
    setLeft(SPRINT_SECONDS);
    setQ(makeSprintQuestion(0));
    setVal('');
    setPhase('run');
    window.setTimeout(() => inputRef.current?.focus(), 30);
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (val.trim() === '') return;
    const ok = Number(val) === q.answer;
    const nextScore = ok ? score + 1 : score;
    setScore(nextScore);
    setFlash(ok ? 'ok' : 'no');
    window.setTimeout(() => setFlash(null), 260);
    setQ(makeSprintQuestion(Math.floor(nextScore / 3)));
    setVal('');
  };

  if (phase === 'ready') {
    return (
      <div className="mdp-sprint mdp-sprint--ready">
        <Timer size={34} />
        <p>Solve as many as you can in {SPRINT_SECONDS} seconds. Sums get harder as you go — good practice for teaching maths at Teach for Basti.</p>
        <button className="mdx-btn" onClick={start}>
          Start
        </button>
        {best > 0 && <small>Your best: {best}</small>}
      </div>
    );
  }

  if (phase === 'done') {
    return (
      <div className="mdp-sprint mdp-sprint--ready">
        <strong className="mdp-sprint__big">{score}</strong>
        <p>{score > 0 && score >= best ? 'A new personal best!' : `Your best is ${best}. Beat your own record next time.`}</p>
        <button className="mdx-btn" onClick={start}>
          <RotateCcw size={15} /> Go again
        </button>
      </div>
    );
  }

  return (
    <div className="mdp-sprint">
      <div className="mdp-sprint__top">
        <span className={left <= 10 ? 'is-low' : ''}>
          <Timer size={15} /> {left}s
        </span>
        <span>
          <CircleCheck size={15} /> {score}
        </span>
      </div>
      <div className="mdp-sprint__meter">
        <span style={{ width: `${(left / SPRINT_SECONDS) * 100}%` }} />
      </div>
      <form className={`mdp-sprint__q${flash ? ` is-${flash}` : ''}`} onSubmit={submit}>
        <span>{q.text} =</span>
        <input ref={inputRef} inputMode="numeric" value={val} onChange={(e) => setVal(e.target.value.replace(/[^\d-]/g, ''))} aria-label="Your answer" />
        <button className="mdx-btn">Enter</button>
      </form>
    </div>
  );
}

/* ── Skill bites ── */
function SkillBites({ onLearn }: { onLearn: () => void }) {
  const [open, setOpen] = useState<string | null>(SKILL_BITES[0].id);
  const [read, setRead] = useStored<string[]>('jaago_skillbites_read', []);
  return (
    <ul className="mdp-bites">
      {SKILL_BITES.map((b) => {
        const isOpen = open === b.id;
        const isRead = read.includes(b.id);
        return (
          <li key={b.id} className={isOpen ? 'is-open' : ''}>
            <button className="mdp-bites__head" onClick={() => setOpen(isOpen ? null : b.id)} aria-expanded={isOpen}>
              {isRead ? <CircleCheck size={16} className="is-ok" /> : <BookOpen size={16} />}
              <span>
                <strong>{b.title}</strong>
                <small>
                  {b.pillar} · {b.minutes} min
                </small>
              </span>
              <ChevronDown size={16} className="mdp-bites__chev" />
            </button>
            {isOpen && (
              <div className="mdp-bites__body">
                <ol>
                  {b.points.map((p) => (
                    <li key={p}>{p}</li>
                  ))}
                </ol>
                {!isRead && (
                  <button
                    className="mdp-link"
                    onClick={() => {
                      setRead((r) => [...r, b.id]);
                      onLearn();
                    }}
                  >
                    <CircleCheck size={14} /> Mark as learned
                  </button>
                )}
              </div>
            )}
          </li>
        );
      })}
    </ul>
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

/* ── Pledges: real-world tasks, verified with proof ── */
function Challenges({ ctx, onAct }: { ctx: DashCtx; onAct: () => void }) {
  return (
    <ul className="mdp-challenges">
      {CHALLENGES.map((c) => {
        const act = ctx.hasActivity(c.id);
        return (
          <li key={c.id}>
            <span className="mdp-list__icon">
              <Target size={16} />
            </span>
            <div>
              <strong>{c.title}</strong>
              <small>
                {c.cause} · {c.days} days · {c.proof}
              </small>
            </div>
            {!act ? (
              <button
                className="mdp-btn-outline"
                onClick={() => {
                  ctx.addActivity({ refId: c.id, kind: 'challenge', title: c.title, when: `${c.days}-day pledge`, status: 'upcoming' });
                  ctx.notify('Pledge taken', `Submit your proof within ${c.days} days.`);
                  onAct();
                }}
              >
                Take pledge
              </button>
            ) : act.status === 'upcoming' ? (
              <button
                className="mdp-btn-outline"
                onClick={() => {
                  ctx.updateActivity(c.id, { status: 'pending', detail: 'Proof submitted' });
                  ctx.notify('Proof submitted', 'A coordinator will verify it shortly.');
                }}
              >
                Submit proof
              </button>
            ) : (
              <span className="mdp-status is-pending">In review</span>
            )}
          </li>
        );
      })}
    </ul>
  );
}

/* ── Community commitments: concrete slots people are counting on ── */
function Commitments({ ctx, onAct }: { ctx: DashCtx; onAct: () => void }) {
  return (
    <ul className="mdp-challenges mdp-spot__gap">
      {COMMITMENTS.map((c) => {
        const act = ctx.hasActivity(c.id);
        return (
          <li key={c.id}>
            <span className="mdp-list__icon">
              <HandHeart size={16} />
            </span>
            <div>
              <strong>{c.title}</strong>
              <small>
                <Clock size={11} /> {c.when} · <MapPin size={11} /> {c.where} · <Users size={11} /> {c.spots - (act ? 1 : 0)} spots left
              </small>
            </div>
            <button
              className={act ? 'mdp-btn-outline is-on' : 'mdp-btn-outline'}
              onClick={() => {
                if (act) ctx.removeActivity(c.id);
                else {
                  ctx.addActivity({ refId: c.id, kind: 'commitment', title: c.title, when: `${c.when} · ${c.where}`, status: 'upcoming' });
                  ctx.notify('Commitment added', 'It now shows on your Home.');
                  onAct();
                }
              }}
            >
              {act ? 'Committed' : 'Commit'}
            </button>
          </li>
        );
      })}
    </ul>
  );
}
