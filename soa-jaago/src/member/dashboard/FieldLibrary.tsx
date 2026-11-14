import { useState } from 'react';
import { BookOpenText, Printer, X, Clock } from 'lucide-react';
import Bookshelf from '../../components/ui/Bookshelf';
import { FIELD_MANUALS } from '../fieldManuals';
import type { FieldManual } from '../fieldManuals';
import { useStored } from './shared';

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

/** Learn & Act → Field Library: JAAGO volunteer manuals on a bookshelf. */
export default function FieldLibrary({ onRead }: { onRead?: () => void }) {
  const [active, setActive] = useState(4);
  const [reading, setReading] = useState(false);
  const [readIds, setReadIds] = useStored<string[]>('jaago_manuals_read', []);
  const m = FIELD_MANUALS[active];
  const books = FIELD_MANUALS.map((x) => ({ id: x.id, title: x.title, sub: x.vol, spine: x.spine, lightSpine: x.lightSpine, cover: x.cover }));

  return (
    <div className="fl">
      <header className="fl-head">
        <span className="mdp-eyebrow">Field Library</span>
        <h2>JAAGO Volunteer Manuals</h2>
        <p>Everything you need on the ground — pick a book from the shelf.</p>
      </header>

      <Bookshelf
        books={books}
        active={active}
        onChange={(i) => {
          setActive(i);
          setReading(false);
        }}
        label="JAAGO volunteer manuals"
      >
        <div className="fl-actions">
          <button className="mdx-btn" onClick={() => setReading((r) => !r)} aria-expanded={reading}>
            <BookOpenText size={16} /> {reading ? 'Close guide' : `Open field guide (${m.minutes} min read)`}
          </button>
          <button className="mdp-btn-outline" onClick={() => printManual(m)}>
            <Printer size={15} /> Pocket PDF
          </button>
        </div>
      </Bookshelf>

      {reading && (
        <article className="fl-guide" style={{ ['--spine' as string]: m.spine }}>
          <header>
            <div>
              <small>
                {m.vol} · {m.pillar}
              </small>
              <h3>{m.title}</h3>
              <span>
                <Clock size={13} /> {m.minutes} min read
              </span>
            </div>
            <button className="fl-close" onClick={() => setReading(false)} aria-label="Close guide">
              <X size={18} />
            </button>
          </header>
          {m.sections.map((s) => (
            <section key={s.heading}>
              <h4>{s.heading}</h4>
              <ul>
                {s.points.map((p) => (
                  <li key={p}>{p}</li>
                ))}
              </ul>
            </section>
          ))}
          <footer>
            {readIds.includes(m.id) ? (
              <span className="fl-done">✓ Read</span>
            ) : (
              <button
                className="mdx-btn"
                onClick={() => {
                  setReadIds((r) => [...r, m.id]);
                  onRead?.();
                }}
              >
                Mark as read
              </button>
            )}
            <small>
              {readIds.length}/{FIELD_MANUALS.length} manuals read
            </small>
          </footer>
        </article>
      )}
    </div>
  );
}
