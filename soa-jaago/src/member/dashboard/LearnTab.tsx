import { useEffect, useMemo, useRef, useState } from 'react';
import NotUpdatedBox from '../../components/ui/NotUpdatedBox';
import { SHOW_DEMO_WHEN_EMPTY, isPlaceholder } from '../../lib/demoContent';
import { DEMO_SKILL_BITES } from '../learningDemo';
import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import {
  ListChecks, CircleCheck, Circle, Target, HandHeart, MapPin, Clock, Users, ArrowLeft, Info, Delete, Check, Send,
  Puzzle, Calculator, Lightbulb, Timer, RotateCcw, Eye, Target as TargetIcon, HeartPulse, GraduationCap, Sprout, ShieldCheck, House, Sparkles, ArrowRight, BookMarked, Flame, Brain, ChevronLeft, ChevronRight, Camera, X,
} from 'lucide-react';
import MemoryMatrix from './MemoryMatrix';
import OwlCoach from '../../components/ui/OwlCoach';
import FieldLibrary from './FieldLibrary';
import RevealText from './RevealText';
import SpotlightStage from '../../components/ui/SpotlightStage';
import { DAILY_GAME_LIMIT, playsToday, addPlayToday, readDaily, makeSprintQuestion, normalizeAnswer, readStreakDays, recordStreak, streakLength } from '../memberGames';
import type { SprintQ } from '../memberGames';
import { CAUSE_SPOTLIGHT } from '../memberImpact';
import { useLearning, loadLearning } from '../learningStore';
import { useTodayLearning, useSkillBites, useManuals, usePaths } from '../learningContent';
import { useEvents } from '../../lib/publicData';
import { useEventRegister } from './useEventRegister';
import { awardGame } from '../gameBoard';
import GameLeaderboard from './GameLeaderboard';
import { useStored } from './shared';
import type { DashCtx } from './shared';

type Spot = 'quiz' | 'riddle' | 'sprint' | 'memory' | 'learn' | 'library' | 'act';

/** One-word theme shown in the Daily Quiz tile corner. */
const QUIZ_THEME = 'Social';

/** Math Sprint benchmark (correct answers in 60 s). */
export function sprintRating(n: number): { label: string; emoji: string } | null {
  if (!n) return null;
  if (n >= 20) return { label: 'Outstanding', emoji: '🏆' };
  if (n >= 12) return { label: 'Excellent', emoji: '🔥' };
  return { label: 'Good', emoji: '👍' };
}

/**
 * Learn & Act — seven tiles. Each has a daily streak (top-left), an ⓘ with its benefit,
 * and a corner badge (bottom-right) showing progress or a hint.
 */
export default function LearnTab({ ctx }: { ctx: DashCtx }) {
  const [open, setOpen] = useState<Spot | null>(null);
  const learning = useLearning(); // progress lives on the server; this re-renders when it changes
  useEffect(() => {
    void loadLearning();
  }, []);
  const daily = readDaily();
  const streaks = readStreakDays();
  const { quiz: dailyQuiz } = useTodayLearning();
  const { data: skillBites } = useSkillBites();
  const { data: manuals } = useManuals();
  const sprintBest = learning.data.sprintBest;
  const memBest = learning.data.matrix.cleared.length ? Math.max(...learning.data.matrix.cleared) : 0;
  const bitesRead = learning.data.skillBitesRead.length;
  const manualsRead = learning.data.manualsRead.length;
  const taken = ctx.hub.pledges.length + ctx.activities.filter((a) => a.kind === 'event').length;
  const actionsTotal = ctx.hub.challenges.length;
  const pct = (a: number, b: number) => `${Math.round((a / Math.max(1, b)) * 100)}%`;

  const mark = (k: Spot) => recordStreak(k);
  const done = (k: 'quiz' | 'riddle') => {
    mark(k);
    void awardGame(k);
  };
  const rating = sprintRating(sprintBest);

  const TILES: { key: Spot; title: string; status: string; icon: LucideIcon; tint: string; done?: boolean; benefit: string; corner: ReactNode }[] = [
    {
      key: 'quiz', title: 'Daily Quiz', status: daily.quiz ? 'Done today' : `${dailyQuiz.length} questions`, icon: ListChecks, tint: '#2563eb', done: daily.quiz,
      benefit: 'Two minutes of facts you can actually use on the ground — causes, health and civic sense.',
      corner: <span className="mdp-corner is-text">{QUIZ_THEME}</span>,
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
      key: 'memory', title: 'Memory Match', status: memBest ? `Level ${memBest} of 10 cleared` : 'Need → action · 10 levels', icon: Brain, tint: '#db2777',
      benefit: 'Trains focus and short-term memory with a pattern that grows every level.',
      corner: (
        <span className="mdp-corner is-icon" aria-hidden="true">
          <Brain size={18} />
        </span>
      ),
    },
    {
      key: 'learn', title: 'Skill Bites', status: `${bitesRead}/${skillBites.length} learned`, icon: Lightbulb, tint: '#0891b2',
      benefit: '3-minute field skills that make your next mission safer and smoother.',
      corner: <span className="mdp-corner is-pct">{pct(bitesRead, skillBites.length)}</span>,
    },
    {
      key: 'library', title: 'Field Library', status: `${manuals.length} volunteer manuals`, icon: BookMarked, tint: '#b45309',
      benefit: 'Read-before-you-go manuals for blood drives, relief work, first aid and more.',
      corner: <span className="mdp-corner is-pct">{pct(manualsRead, manuals.length)}</span>,
    },
    {
      key: 'act', title: 'Take Action', status: taken ? `${taken} active` : 'Pledges & events', icon: HandHeart, tint: '#16a34a',
      benefit: 'Turns learning into real work — pledges and commitments that become verified activities.',
      corner: <span className="mdp-corner is-pct">{pct(ctx.hub.pledges.length, actionsTotal)}</span>,
    },
  ];

  const tile = TILES.find((t) => t.key === open);

  if (open && tile && open !== 'riddle') {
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
          {open === 'sprint' && <MathSprint onDone={() => (mark('sprint'), void awardGame('sprint'))} />}
          {open === 'memory' && <MemoryMatrix onWin={() => (mark('memory'), void awardGame('memory'))} />}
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
      {open === 'riddle' && (
        <SpotlightStage onClose={() => setOpen(null)} label="Riddle of the Day">
          <RiddleCard solvedToday={Boolean(daily.riddle)} onSolved={() => done('riddle')} />
        </SpotlightStage>
      )}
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

      {/* Activity leaderboard: top 3 and your place, refreshed with Update */}
      <GameLeaderboard profile={ctx.profile} />
    </div>
  );
}

/* ── Daily quiz — explanation after every answer ── */
function QuizCard({ onDone }: { onDone: () => void }) {
  const [i, setI] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [correct, setCorrect] = useState(0);
  const [finished, setFinished] = useState(false);
  const { quiz: DAILY_QUIZ, loading: quizLoading } = useTodayLearning();
  const q = DAILY_QUIZ[i];

  const [answered, setAnswered] = useState(0); // the owl ruffles each time you answer
  if (!q && quizLoading) return <p className="mdx-muted">Loading today’s quiz…</p>;
  // No quiz published today: keep the whole quiz screen (coach, progress, question and answer slots) so the layout
  // is visible, with every slot empty until the JAAGO team adds questions.
  if (!q)
    return (
      <div className="mdp-quiz is-empty">
        <OwlCoach height={230} nudge={0} say="Hoo! Today’s questions aren’t up yet." label="Quiz coach" />
        <div className="mdx-quiz__progress" aria-hidden="true">
          {[0, 1, 2, 3, 4].map((k) => (
            <span key={k} />
          ))}
        </div>
        <p className="mdx-quiz__q mdp-quiz__empty-q">Not Updated</p>
        <div className="mdx-quiz__opts" aria-label="No answers yet">
          {[0, 1, 2, 3].map((k) => (
            <button key={k} type="button" disabled className="is-empty-slot">
              —
            </button>
          ))}
        </div>
        <p className="mdx-muted mdp-quiz__empty-note">Today’s quiz appears here once the JAAGO team publishes it.</p>
      </div>
    );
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
  const { riddle: todays, loading: riddleLoading } = useTodayLearning();
  const riddle = todays ?? { q: riddleLoading ? 'Loading today’s riddle…' : 'There is no riddle today — check back tomorrow.', answers: [] as string[], hint: '', reveal: '' };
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
      <span className="mdp-riddle__eyebrow">
        <Puzzle size={14} /> Riddle of the Day
      </span>
      <p className="mdp-riddle__q">
        “<RevealText text={riddle.q} delay={1500} />”
      </p>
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
  // opening the tile starts the sprint straight away
  const [phase, setPhase] = useState<'run' | 'done' | 'limit'>(() => (playsToday('sprint') >= DAILY_GAME_LIMIT ? 'limit' : 'run'));
  const [runs, setRuns] = useState(() => playsToday('sprint'));
  const counted = useRef(false);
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

  // the sprint that starts on open counts as one of today's runs
  useEffect(() => {
    boxRef.current?.focus();
    if (counted.current || phase !== 'run') return;
    counted.current = true;
    setRuns(addPlayToday('sprint'));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (phase !== 'done') return;
    if (score > best) setBest(score);
    onDone();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);

  const start = () => {
    if (runs >= DAILY_GAME_LIMIT) return;
    setRuns(addPlayToday('sprint'));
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

  if (phase === 'limit') {
    return (
      <div className="ms ms--ready">
        <span className="ms-badge">
          <Calculator size={28} />
        </span>
        <strong className="ms-big">{best}</strong>
        <p>your best · {sprintRating(best) ? `${sprintRating(best)!.emoji} ${sprintRating(best)!.label}` : 'not rated yet'}</p>
        <p className="ms-limit">You’ve done today’s {DAILY_GAME_LIMIT} sprints. New sprints unlock tomorrow.</p>
      </div>
    );
  }

  if (phase === 'done') {
    return (
      <div className="ms ms--ready">
        <span className="ms-badge">
          <Calculator size={28} />
        </span>
        <div className="ms-result">
          <strong className="ms-big">{score}</strong>
          <span className="mdp-tip ms-rules">
            <button type="button" className="mdp-tip__btn" aria-label="How the sprint is scored">
              <Info size={14} />
            </button>
            <span className="mdp-tip__bubble" role="tooltip">
              <b>How scoring works</b>
              <span>+1 for every correct answer in {SPRINT_SECONDS} s.</span>
              <span>A wrong answer costs nothing, but you stay on it until it’s right.</span>
              <span>Questions get harder after every 3 correct answers.</span>
              <span>Accuracy = correct ÷ attempts.</span>
              <span>👍 Good 1–11 · 🔥 Excellent 12–19 · 🏆 Outstanding 20+</span>
              <span>Your best score is saved and shown on the tile.</span>
            </span>
          </span>
        </div>
        <p>
          correct in {SPRINT_SECONDS} s · accuracy {tries ? Math.round((score / tries) * 100) : 0}%{' '}
          {rating && (
            <b>
              {rating.emoji} {rating.label}
            </b>
          )}
        </p>
        <p className="ms-sub">
          <TargetIcon size={14} /> {score > 0 && score >= best ? 'A new personal best!' : `Your best is ${best}.`}
        </p>
        {runs < DAILY_GAME_LIMIT ? (
          <button className="mdx-btn" onClick={start}>
            <RotateCcw size={15} /> Go again · {DAILY_GAME_LIMIT - runs} left today
          </button>
        ) : (
          <p className="ms-limit">That’s today’s {DAILY_GAME_LIMIT} sprints — come back tomorrow.</p>
        )}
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

/* ── Skill Bites — pick a card, read three short steps, answer one check (content from learning/skill-bites/) ── */
const PILLAR_LOOK: Record<string, { icon: LucideIcon; color: string }> = {
  Health: { icon: HeartPulse, color: '#dc2626' },
  Education: { icon: GraduationCap, color: '#2563eb' },
  Environment: { icon: Sprout, color: '#16a34a' },
  'De-Addiction': { icon: ShieldCheck, color: '#0891b2' },
  'Village Development': { icon: House, color: '#b45309' },
};
const lookOf = (pillar: string) => PILLAR_LOOK[pillar] ?? { icon: Lightbulb, color: '#7c3aed' };

function SkillBites({ onLearn }: { onLearn: () => void }) {
  const { data: liveBites, loading: bitesLoading } = useSkillBites();
  // nothing published yet: one sample (first aid) and "Not Updated" cards (member/learningDemo.ts)
  const SKILL_BITES = !bitesLoading && !liveBites.length && SHOW_DEMO_WHEN_EMPTY ? DEMO_SKILL_BITES : liveBites;
  const realCount = SKILL_BITES.filter((x) => !isPlaceholder(x)).length;
  const [pick, setPick] = useState<string | null>(null);
  const [step, setStep] = useState(0);
  const [answer, setAnswer] = useState<number | null>(null);
  const [read, setRead] = useStored<string[]>('jaago_skillbites_read', []);
  const b = SKILL_BITES.find((x) => x.id === pick);

  const open = (id: string) => {
    setPick(id);
    setStep(0);
    setAnswer(null);
  };

  if (!b) {
    return (
      <div className="sb2">
        <header className="lx-hero" style={{ ['--tint' as string]: '#0891b2' }}>
          <span className="lx-hero__orb is-a" aria-hidden="true" />
          <span className="lx-hero__orb is-b" aria-hidden="true" />
          <span className="mdp-eyebrow">Skill Bites</span>
          <h3>
            <RevealText text="One field skill. Three minutes." />
          </h3>
          <p>Pick a card, read three short steps, answer one quick check.</p>
          <span className="lx-hero__pill">
            <CircleCheck size={14} /> {read.length}/{realCount} learned
          </span>
        </header>
        <div className="sb2-grid">
          {SKILL_BITES.map((x, i) => {
            if (isPlaceholder(x))
              return <NotUpdatedBox key={x.id} className="sb2-not-updated" hint="A new 3-minute skill appears here once it is published." />;
            const L = lookOf(x.pillar);
            const done = read.includes(x.id);
            return (
              <button key={x.id} className={`sb2-card${done ? ' is-done' : ''}`} style={{ ['--tint' as string]: L.color, ['--i' as string]: i }} onClick={() => open(x.id)}>
                <span className="sb2-card__icon">
                  <L.icon size={22} />
                </span>
                <strong>{x.title}</strong>
                <small>
                  {x.pillar} · {x.minutes} min · {x.points.length} steps
                </small>
                <span className="sb2-card__go">
                  {done ? (
                    <>
                      <CircleCheck size={15} /> Learned
                    </>
                  ) : (
                    <>
                      Start <ArrowRight size={15} />
                    </>
                  )}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  const L = lookOf(b.pillar);
  const check = b.check ?? { q: 'Did you read all the steps?', options: ['Yes', 'Not yet'], answer: 0 };
  const total = b.points.length + 1;
  const onCheck = step >= b.points.length;
  const right = answer !== null && answer === check.answer;
  const choose = (i: number) => {
    setAnswer(i);
    if (i === check.answer && !read.includes(b.id)) {
      setRead((r) => [...r, b.id]);
      onLearn();
    }
  };
  const nextBite = SKILL_BITES.find((x) => !isPlaceholder(x) && !read.includes(x.id) && x.id !== b.id);

  return (
    <div className="sb2" style={{ ['--tint' as string]: L.color }}>
      <button className="sb2-back" onClick={() => setPick(null)}>
        <ChevronLeft size={15} /> All skills
      </button>
      <article className="sb2-lesson">
        <header>
          <span className="sb2-card__icon">
            <L.icon size={22} />
          </span>
          <div>
            <small>
              {b.pillar} · {b.minutes} min
            </small>
            <h3>{b.title}</h3>
          </div>
        </header>
        <div className="sb2-dots" aria-label={`Step ${Math.min(step + 1, total)} of ${total}`}>
          {Array.from({ length: total }, (_, k) => (
            <i key={k} className={k < step ? 'is-done' : k === step ? 'is-now' : ''} />
          ))}
        </div>
        <div className="sb2-stage" key={`${b.id}-${step}`}>
          {!onCheck ? (
            <>
              <span className="sb2-num">{String(step + 1).padStart(2, '0')}</span>
              <p className="sb2-text">{b.points[step]}</p>
            </>
          ) : right ? (
            <div className="sb2-win">
              <span className="sb2-win__badge">
                <Check size={30} strokeWidth={3} />
              </span>
              <p className="sb2-text">Learned — nice work.</p>
              {nextBite && (
                <button className="mdx-btn" onClick={() => open(nextBite.id)}>
                  Next skill: {nextBite.title} <ArrowRight size={15} />
                </button>
              )}
            </div>
          ) : (
            <>
              <span className="sb2-num">?</span>
              <p className="sb2-text">{check.q}</p>
              <div className="sb2-opts">
                {check.options.map((o, i) => (
                  <button key={o} className={answer === i ? 'is-wrong' : ''} onClick={() => choose(i)}>
                    {o}
                  </button>
                ))}
              </div>
              {answer !== null && <p className="sb2-hint">Not quite — try the other one.</p>}
            </>
          )}
        </div>
        {!(onCheck && right) && (
          <footer>
            <button className="mdp-link" onClick={() => setStep((s) => Math.max(0, s - 1))} disabled={step === 0}>
              <ChevronLeft size={15} /> Back
            </button>
            {!onCheck && (
              <button className="mdx-btn" onClick={() => setStep((s) => s + 1)}>
                {step + 1 === b.points.length ? 'Quick check' : 'Next'} <ChevronRight size={15} />
              </button>
            )}
          </footer>
        )}
      </article>
    </div>
  );
}

/* ── Cause-based learning paths ── */
function LearningPaths() {
  const { data: LEARNING_PATHS } = usePaths();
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


/* ── Take Action — one simple list at a time: personal pledges or events to show up for ── */
const PLEDGE_STEPS = ['Pledge taken', 'Doing it', 'Proof sent', 'Verified'];

function TakeAction({ ctx, onAct }: { ctx: DashCtx; onAct: () => void }) {
  const [view, setView] = useState<'pledges' | 'commitments'>('pledges');
  const [proofFor, setProofFor] = useState<number | null>(null);
  const [proof, setProof] = useState('');
  const [proofPhoto, setProofPhoto] = useState<File | null>(null);
  const [sending, setSending] = useState(false);
  const proofPhotoUrl = useMemo(() => (proofPhoto ? URL.createObjectURL(proofPhoto) : null), [proofPhoto]);
  useEffect(() => () => { if (proofPhotoUrl) URL.revokeObjectURL(proofPhotoUrl); }, [proofPhotoUrl]);
  const { hub } = ctx;
  const { data: allEvents } = useEvents();
  const events = allEvents.filter((e) => e.status !== 'COMPLETED');
  const mine = hub.pledges.length + ctx.activities.filter((a) => a.kind === 'event').length;
  const { register, modal } = useEventRegister(hub);

  return (
    <div className="ta2">
      {modal}
      <header className="lx-hero" style={{ ['--tint' as string]: '#16a34a' }}>
        <span className="lx-hero__orb is-a" aria-hidden="true" />
        <span className="lx-hero__orb is-b" aria-hidden="true" />
        <span className="mdp-eyebrow">Take Action</span>
        <h3>
          <RevealText text="Turn what you learn into real work." />
        </h3>
        <p>Pick one thing you can actually do this week. A coordinator verifies it, then it counts.</p>
        <span className="lx-hero__pill">
          <HandHeart size={14} /> {mine} active
        </span>
      </header>

      <div className="ta2-switch" role="tablist" aria-label="Kind of action">
        <span className={`ta2-switch__thumb${view === 'commitments' ? ' is-right' : ''}`} aria-hidden="true" />
        <button role="tab" aria-selected={view === 'pledges'} className={view === 'pledges' ? 'is-on' : ''} onClick={() => setView('pledges')}>
          <Target size={15} /> Pledges <small>{hub.challenges.length}</small>
        </button>
        <button role="tab" aria-selected={view === 'commitments'} className={view === 'commitments' ? 'is-on' : ''} onClick={() => setView('commitments')}>
          <HandHeart size={15} /> Commitments <small>{events.length}</small>
        </button>
      </div>
      <p className="ta2-explain">
        {view === 'pledges' ? 'Personal challenges — do it on your own time and send simple proof.' : 'Real events people are counting on — show up at the time and place.'}
      </p>

      <div className="ta2-list" key={view}>
        {view === 'pledges' && hub.challenges.length === 0 && <p className="mdx-muted">No challenges are open right now.</p>}
        {view === 'commitments' && events.length === 0 && <p className="mdx-muted">No upcoming events yet.</p>}
        {view === 'pledges'
          ? hub.challenges.map((c, i) => {
              const entry = hub.pledges.find((p) => p.challengeId === c.id);
              // server steps: 0 taken · 1 doing · 2 proof sent · 3 verified
              const stage = entry ? Math.min(3, Math.max(0, entry.step)) : -1;
              return (
                <article key={c.id} className={`ta2-card${stage >= 0 ? ' is-on' : ''}`} style={{ ['--i' as string]: i }}>
                  <div className="ta2-card__top">
                    <span className="ta2-chip">{c.cause}</span>
                    <span className="ta2-days">
                      <Clock size={13} /> {c.days} days{entry && entry.daysLeft > 0 ? ` · ${entry.daysLeft} left` : ''}
                    </span>
                  </div>
                  <strong>{c.title}</strong>
                  <small>{c.proof}</small>
                  <div className="ta2-track" aria-label={stage >= 0 ? `Step ${stage + 1} of 4: ${PLEDGE_STEPS[stage]}` : 'Not started'}>
                    <span className="ta2-track__fill" style={{ width: `${(Math.max(stage, 0) / 3) * 100}%` }} />
                    {PLEDGE_STEPS.map((st, k) => (
                      <i key={st} className={k <= stage ? 'is-done' : ''} title={st} />
                    ))}
                  </div>
                  <span className="ta2-stage">{stage < 0 ? 'Not started yet' : `Step ${stage + 1} of 4 · ${PLEDGE_STEPS[stage]}`}</span>
                  {!entry ? (
                    <button
                      className="mdx-btn"
                      onClick={async () => {
                        await hub.takePledge(c.id);
                        onAct();
                      }}
                    >
                      <Sparkles size={15} /> Take the pledge
                    </button>
                  ) : entry.status === 'doing' ? (
                    proofFor === entry.id ? (
                      <div className="ta2-proof">
                        <label className="ta2-proof__field">
                          <span>Description</span>
                          <textarea rows={2} maxLength={600} value={proof} placeholder={c.proof} onChange={(e) => setProof(e.target.value)} aria-label="Describe what you did" disabled={sending} />
                        </label>
                        <div className="ta2-proof__field">
                          <span>Photo proof</span>
                          {proofPhoto && proofPhotoUrl ? (
                            <span className="ta2-proof__photo">
                              <img src={proofPhotoUrl} alt="Selected proof" />
                              <button type="button" className="ta2-proof__remove" onClick={() => setProofPhoto(null)} disabled={sending} aria-label="Remove photo">
                                <X size={13} />
                              </button>
                            </span>
                          ) : (
                            <label className="mdx-btn ta2-proof__pick">
                              <Camera size={15} /> Choose a photo
                              <input
                                type="file"
                                accept="image/jpeg,image/png,image/webp"
                                hidden
                                disabled={sending}
                                onChange={(e) => {
                                  setProofPhoto(e.target.files?.[0] ?? null);
                                  e.target.value = '';
                                }}
                              />
                            </label>
                          )}
                        </div>
                        <button
                          className="mdx-btn"
                          disabled={sending || proof.trim().length < 5 || !proofPhoto}
                          onClick={async () => {
                            if (!proofPhoto) return;
                            setSending(true);
                            try {
                              await hub.sendPledgeProof(entry.id, proof.trim(), proofPhoto);
                              setProof('');
                              setProofPhoto(null);
                              setProofFor(null);
                              onAct();
                            } finally {
                              setSending(false);
                            }
                          }}
                        >
                          <Send size={15} /> {sending ? 'Sending…' : 'Send'}
                        </button>
                      </div>
                    ) : (
                      <button className="mdx-btn" onClick={() => setProofFor(entry.id)}>
                        <Send size={15} /> Send my proof
                      </button>
                    )
                  ) : entry.status === 'verified' ? (
                    <span className="mdp-status is-completed">Verified</span>
                  ) : (
                    <span className="mdp-status is-pending">{entry.status === 'expired' ? 'Deadline passed' : entry.status === 'not_accepted' ? 'Not accepted' : 'Waiting for a coordinator'}</span>
                  )}
                </article>
              );
            })
          : events.map((e, i) => {
              const act = ctx.hasActivity(`event:${e.id}`);
              const left = e.volunteers ? Math.max(0, e.volunteers.total - e.volunteers.current) : null;
              return (
                <article key={e.id} className={`ta2-card${act ? ' is-on' : ''}`} style={{ ['--i' as string]: i }}>
                  <strong>{e.title}</strong>
                  <div className="ta2-where">
                    <span>
                      <Clock size={13} /> {e.date}
                      {e.startTime ? ` · ${e.startTime}` : ''}
                    </span>
                    <span>
                      <MapPin size={13} /> {e.venue}
                    </span>
                  </div>
                  {left !== null && e.volunteers && (
                    <div className="ta2-spots">
                      <span>
                        <Users size={13} /> {left ? `${left} of ${e.volunteers.total} spots left` : 'Full — waitlist open'}
                      </span>
                      <i>
                        <b style={{ width: `${(e.volunteers.current / Math.max(1, e.volunteers.total)) * 100}%` }} />
                      </i>
                    </div>
                  )}
                  <button
                    className={act ? 'mdp-btn-outline is-on' : 'mdx-btn'}
                    onClick={async () => {
                      if (act) await hub.cancelEvent(e.id);
                      else {
                        register(e, (status) => {
                          if (status) {
                            ctx.notify(status === 'WAITLISTED' ? 'You’re on the waitlist' : 'Commitment added', 'It now shows on your Home.');
                            onAct();
                          }
                        });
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
