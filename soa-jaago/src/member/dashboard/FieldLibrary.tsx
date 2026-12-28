import { useEffect, useState } from 'react';
import { Play, Pause, Square, Printer, Clock, ChevronLeft, ChevronRight, CircleCheck, BookOpen, ListOrdered, Timer, RotateCcw } from 'lucide-react';
import Bookshelf from '../../components/ui/Bookshelf';
import { useManuals } from '../learningContent';
import type { FieldManual } from '../fieldManuals';
import { useStored } from './shared';
import RevealText from './RevealText';
import NotUpdatedBox from '../../components/ui/NotUpdatedBox';
import { SHOW_DEMO_WHEN_EMPTY, isPlaceholder } from '../../lib/demoContent';
import { DEMO_MANUALS } from '../learningDemo';

/** Opens a clean, printable copy of a manual (the browser's print dialog can save it as a PDF). */
function printManual(m: FieldManual) {
  const w = window.open('', '_blank', 'noopener=no,width=760,height=900');
  if (!w) return;
  const esc = (s: string) => s.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]!);
  w.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>${esc(m.title)} — JAAGO Field Manual</title>
<style>body{font-family:Inter,Segoe UI,system-ui,sans-serif;max-width:640px;margin:40px auto;padding:0 20px;color:#0f172a;line-height:1.6}
h1{font-family:'Playfair Display',Georgia,serif;margin:4px 0 4px}small{color:#c2410c;font-weight:800;letter-spacing:.12em;text-transform:uppercase}
h2{font-size:16px;margin:22px 0 6px}li{margin:4px 0}.meta{color:#64748b}</style></head><body>
<small>JAAGO Volunteer Field Manual · ${esc(m.vol)}</small><h1>${esc(m.title)}</h1><p class="meta">${esc(m.pillar)} · ${m.minutes} min read</p>
${m.sections.map((s) => `<h2>${esc(s.heading)}</h2><ul>${s.points.map((p) => `<li>${esc(p)}</li>`).join('')}</ul>`).join('')}
<p class="meta" style="margin-top:28px">SOA JAAGO · Awaken. Act. Uplift.</p></body></html>`);
  w.document.close();
  w.focus();
  w.print();
}

const fmt = (sec: number) => `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;

type Mode = 'detail' | 'reading' | 'finished';

/**
 * Learn & Act → Field Library.
 * Left: the bookshelf — pick a manual. Right: its details; ▶ starts a timed, section-by-section
 * reading session (pause / resume / stop), and finishing marks it read with your reading time.
 */
export default function FieldLibrary({ onRead }: { onRead?: () => void }) {
  const { data: live, loading } = useManuals();
  // nothing published yet: one sample manual (blood donation) and "Not Updated" books (member/learningDemo.ts)
  const manuals = !loading && !live.length && SHOW_DEMO_WHEN_EMPTY ? DEMO_MANUALS : live;
  if (!manuals.length) {
    return (
      <div className="fl2">
        <p className="mdx-muted">{loading ? 'Loading the library…' : 'No field manuals have been published yet.'}</p>
      </div>
    );
  }
  return <FieldLibraryInner manuals={manuals} onRead={onRead} />;
}

function FieldLibraryInner({ manuals: FIELD_MANUALS, onRead }: { manuals: FieldManual[]; onRead?: () => void }) {
  const [active, setActive] = useState(() => FIELD_MANUALS[0]?.id.startsWith('demo-') ? 0 : Math.min(4, FIELD_MANUALS.length - 1));
  const [mode, setMode] = useState<Mode>('detail');
  const [section, setSection] = useState(0);
  const [elapsed, setElapsed] = useState(0);
  const [paused, setPaused] = useState(false);
  const [readIds, setReadIds] = useStored<string[]>('jaago_manuals_read', []);
  const [times, setTimes] = useStored<Record<string, number>>('jaago_manuals_time', {});
  const selectedIndex = Math.max(0, Math.min(active, FIELD_MANUALS.length - 1));
  const m = FIELD_MANUALS[selectedIndex]!;
  const books = FIELD_MANUALS.map((x) => ({ id: x.id, title: x.title, sub: x.vol, spine: x.spine, lightSpine: x.lightSpine, cover: x.cover }));
  const isRead = readIds.includes(m.id);
  const target = m.minutes * 60;
  const last = section === m.sections.length - 1;

  // reading timer
  useEffect(() => {
    if (mode !== 'reading' || paused) return;
    const id = window.setInterval(() => setElapsed((s) => s + 1), 1000);
    return () => window.clearInterval(id);
  }, [mode, paused]);

  const pick = (i: number) => {
    setActive(i);
    setMode('detail');
  };
  const play = () => {
    setSection(0);
    setElapsed(0);
    setPaused(false);
    setMode('reading');
  };
  const finish = () => {
    setMode('finished');
    setTimes((t) => ({ ...t, [m.id]: t[m.id] ? Math.min(t[m.id], elapsed) : elapsed }));
    if (!isRead) {
      setReadIds((r) => [...r, m.id]);
      onRead?.();
    }
  };

  return (
    <div className="fl2">
      <aside className="fl2-shelf">
        <header className="fl-head">
          <span className="mdp-eyebrow">Field Library</span>
          <h2>
            <RevealText text="JAAGO Volunteer Manuals" />
          </h2>
          <p>
            {readIds.length}/{FIELD_MANUALS.length} read · pick a book from the shelf
          </p>
        </header>
        <Bookshelf books={books} active={selectedIndex} onChange={pick} label="JAAGO volunteer manuals" />
      </aside>

      <section className="fl2-panel" style={{ ['--spine' as string]: m.spine }} key={`${m.id}-${mode}`} aria-live="polite">
        {mode === 'detail' && isPlaceholder(m) && <NotUpdatedBox className="fl2-not-updated" hint="This manual appears here once the JAAGO team publishes it." />}
        {mode === 'detail' && !isPlaceholder(m) && (
          <>
            <div className="fl2-cover">
              <img src={m.cover} alt="" />
              <span className="fl2-cover__tag">
                {m.vol} · {m.pillar}
              </span>
            </div>
            <h3 className="fl2-title">
              <RevealText text={m.title} />
            </h3>
            <div className="fl2-meta">
              <span>
                <Clock size={14} /> {m.minutes} min read
              </span>
              <span>
                <ListOrdered size={14} /> {m.sections.length} sections
              </span>
              <span className={isRead ? 'is-done' : ''}>
                {isRead ? <CircleCheck size={14} /> : <BookOpen size={14} />} {isRead ? `Read${times[m.id] ? ` · best ${fmt(times[m.id])}` : ''}` : 'Not read yet'}
              </span>
            </div>
            <ol className="fl2-toc">
              {m.sections.map((s, i) => (
                <li key={s.heading}>
                  <i>{String(i + 1).padStart(2, '0')}</i>
                  {s.heading}
                  <small>{s.points.length} points</small>
                </li>
              ))}
            </ol>
            <div className="fl2-actions">
              <button className="fl2-play" onClick={play}>
                <span className="fl2-play__icon">
                  <Play size={18} fill="currentColor" />
                </span>
                {isRead ? 'Read again' : 'Start reading'}
                <small>timer starts</small>
              </button>
              <button className="mdp-btn-outline" onClick={() => printManual(m)}>
                <Printer size={15} /> Pocket PDF
              </button>
            </div>
          </>
        )}

        {mode === 'reading' && (
          <div className="fl2-reader">
            <header className="fl2-reader__bar">
              <div>
                <small>
                  {m.vol} · Section {section + 1} of {m.sections.length}
                </small>
                <strong>{m.title}</strong>
              </div>
              <div className={`fl2-timer${elapsed > target ? ' is-over' : ''}${paused ? ' is-paused' : ''}`}>
                <Timer size={15} /> {fmt(elapsed)} <span>/ {m.minutes}:00</span>
              </div>
            </header>
            <div className="fl2-progress" aria-hidden="true">
              {m.sections.map((_, i) => (
                <i key={i} className={i < section ? 'is-done' : i === section ? 'is-now' : ''} />
              ))}
            </div>
            <article className={`fl2-page${paused ? ' is-paused' : ''}`} key={section}>
              <h4>
                <span>{String(section + 1).padStart(2, '0')}</span> {m.sections[section].heading}
              </h4>
              <ul>
                {m.sections[section].points.map((p, i) => (
                  <li key={p} style={{ ['--i' as string]: i }}>
                    {p}
                  </li>
                ))}
              </ul>
              {paused && <div className="fl2-pausecover">Paused</div>}
            </article>
            <footer className="fl2-controls">
              <button className="fl2-ctl" onClick={() => setPaused((p) => !p)} aria-label={paused ? 'Resume' : 'Pause'}>
                {paused ? <Play size={16} fill="currentColor" /> : <Pause size={16} />}
              </button>
              <button className="fl2-ctl" onClick={() => setMode('detail')} aria-label="Stop reading">
                <Square size={14} fill="currentColor" />
              </button>
              <span className="fl2-spacer" />
              <button className="mdp-link" onClick={() => setSection((s) => s - 1)} disabled={section === 0}>
                <ChevronLeft size={15} /> Back
              </button>
              {last ? (
                <button className="mdx-btn" onClick={finish} disabled={paused}>
                  <CircleCheck size={15} /> Finish
                </button>
              ) : (
                <button className="mdx-btn" onClick={() => setSection((s) => s + 1)} disabled={paused}>
                  Next <ChevronRight size={15} />
                </button>
              )}
            </footer>
          </div>
        )}

        {mode === 'finished' && (
          <div className="fl2-done">
            <span className="fl2-done__badge">
              <CircleCheck size={30} />
            </span>
            <h3>
              <RevealText text="Manual complete" />
            </h3>
            <p>
              You read <b>{m.title}</b> in <b>{fmt(elapsed)}</b>
              {elapsed <= target ? ` — within the ${m.minutes}-minute guide.` : '.'}
            </p>
            <p className="fl2-done__sub">
              {readIds.length}/{FIELD_MANUALS.length} manuals read
            </p>
            <div className="fl2-actions">
              <button className="mdx-btn" onClick={() => pick(Math.min(FIELD_MANUALS.length - 1, active + 1))} disabled={active === FIELD_MANUALS.length - 1}>
                Next manual <ChevronRight size={15} />
              </button>
              <button className="mdp-btn-outline" onClick={() => setMode('detail')}>
                <RotateCcw size={15} /> Back to details
              </button>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
