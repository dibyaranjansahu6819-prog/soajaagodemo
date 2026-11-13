import { useState } from 'react';
import {
  Lightbulb, ListChecks, BookOpen, CircleCheck, Circle, ChevronDown, Target, HandHeart, MapPin, Clock, Users,
  ArrowRight, Sparkles,
} from 'lucide-react';
import { DAILY_QUIZ, readDaily, markDaily } from '../memberGames';
import {
  CAUSE_SPOTLIGHT, SKILL_BITES, LEARNING_PATHS, CHALLENGES, COMMITMENTS,
} from '../memberImpact';
import { PageHead, SectionHead, useStored } from './shared';
import type { DashCtx } from './shared';

export default function LearnTab({ ctx }: { ctx: DashCtx }) {
  return (
    <div className="mdp-learn">
      <PageHead
        eyebrow="Learn & Act"
        title="Understand the cause, then act on it"
        sub="Short, practical learning tied to real JAAGO work. Learning builds your knowledge — points come from the verified action that follows."
      />

      {/* Cause Spotlight (replaces Riddle of the Day) */}
      <section className="mdp-spotlight">
        <img src={CAUSE_SPOTLIGHT.image} alt="" loading="lazy" />
        <div className="mdp-spotlight__body">
          <span className="mdp-eyebrow">
            <Lightbulb size={13} /> Cause spotlight · {CAUSE_SPOTLIGHT.pillar}
          </span>
          <h2>{CAUSE_SPOTLIGHT.cause}</h2>
          <p>{CAUSE_SPOTLIGHT.fact}</p>
          <p className="mdp-spotlight__do">
            <b>What JAAGO does:</b> {CAUSE_SPOTLIGHT.whatWeDo}
          </p>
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

      <div className="mdp-grid mdp-grid--main">
        <QuizCard />
        <SkillBites />
      </div>

      <LearningPaths />

      <div className="mdp-grid mdp-grid--half">
        <Challenges ctx={ctx} />
        <Commitments ctx={ctx} />
      </div>
    </div>
  );
}

/* ── Daily awareness quiz — educational, explanation after every answer ── */
function QuizCard() {
  const [i, setI] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [correct, setCorrect] = useState(0);
  const [finished, setFinished] = useState(false);
  const [doneToday, setDoneToday] = useState(() => Boolean(readDaily().quiz));
  const q = DAILY_QUIZ[i];

  const pick = (idx: number) => {
    if (picked !== null) return;
    setPicked(idx);
    if (idx === q.answer) setCorrect((c) => c + 1);
  };
  const next = () => {
    if (i + 1 < DAILY_QUIZ.length) {
      setI(i + 1);
      setPicked(null);
    } else {
      setFinished(true);
      markDaily('quiz');
      setDoneToday(true);
    }
  };
  const restart = () => {
    setI(0);
    setPicked(null);
    setCorrect(0);
    setFinished(false);
  };

  return (
    <section className="mdp-card mdp-quiz">
      <SectionHead
        title="Daily awareness quiz"
        sub="5 questions · explanations included"
        action={<span className="mdp-tag"><ListChecks size={13} /> {doneToday ? 'Taken today' : 'New today'}</span>}
      />
      {finished ? (
        <div className="mdp-quiz__result">
          <strong>
            {correct}/{DAILY_QUIZ.length}
          </strong>
          <p>{correct >= 4 ? 'Well informed! Share one fact you learned with a friend today.' : 'Good start — each explanation above is worth remembering.'}</p>
          <button className="mdp-link" onClick={restart}>
            Review again
          </button>
        </div>
      ) : (
        <>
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
        </>
      )}
    </section>
  );
}

/* ── Skill Bites (replaces Math Sprint) ── */
function SkillBites() {
  const [open, setOpen] = useState<string | null>(SKILL_BITES[0].id);
  const [read, setRead] = useStored<string[]>('jaago_skillbites_read', []);
  return (
    <section className="mdp-card">
      <SectionHead
        title="Skill bites"
        sub="3–4 minute field skills"
        action={<span className="mdp-tag"><Sparkles size={13} /> {read.length}/{SKILL_BITES.length} learned</span>}
      />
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
                    <button className="mdp-link" onClick={() => setRead((r) => [...r, b.id])}>
                      <CircleCheck size={14} /> Mark as learned
                    </button>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </section>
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
    <section className="mdp-block">
      <SectionHead title="Learning paths" sub="Short modules grouped by cause" />
      <div className="mdp-paths">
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
    </section>
  );
}

/* ── Social & environmental challenges ── */
function Challenges({ ctx }: { ctx: DashCtx }) {
  return (
    <section className="mdp-card">
      <SectionHead title="Challenges" sub="Real-world tasks, verified with proof" />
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
                    ctx.addActivity({ refId: c.id, kind: 'challenge', title: c.title, when: `${c.days}-day challenge`, status: 'upcoming' });
                    ctx.notify('Challenge accepted', `Submit your proof within ${c.days} days.`);
                  }}
                >
                  Accept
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
    </section>
  );
}

/* ── Community commitments (replaces generic pledges) ── */
function Commitments({ ctx }: { ctx: DashCtx }) {
  return (
    <section className="mdp-card">
      <SectionHead title="Community commitments" sub="Concrete slots people are counting on" />
      <ul className="mdp-challenges">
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
                    ctx.notify('Commitment added', 'It now shows on your Home under upcoming commitments.');
                  }
                }}
              >
                {act ? 'Committed' : 'Commit'}
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
