// Learn & Act content editor: today's quiz bank, riddles, skill bites, field manuals and learning paths.
// Used by the main admin and by the event-team local admin (the backend allows both on admin/learning/ and
// audits every write). Members see changes within a minute (the member endpoints are cached for 60 s).
import { useState } from 'react';
import { Plus, Pencil, Trash2, Eye, EyeOff } from 'lucide-react';
import { aDelete, aGet, aPatch, aPost, errorMessage, rows, useAdminData } from './adminApi';
import './adminPanels.css';

type Kind = 'text' | 'number' | 'lines' | 'color' | 'index' | 'sections' | 'checkbox';
interface Field {
  key: string;
  label: string;
  kind: Kind;
  required?: boolean;
  hint?: string;
  /** shown only on the second row of a two-column layout */
  half?: boolean;
}
interface Tab {
  key: string;
  label: string;
  path: string;
  noun: string;
  fields: Field[];
  title: (r: Row) => string;
  sub: (r: Row) => string;
  blank: Record<string, unknown>;
}
type Row = Record<string, unknown> & { id: number | string; isActive?: boolean };

const TABS: Tab[] = [
  {
    key: 'quiz',
    label: 'Quiz questions',
    path: 'admin/learning/quiz-questions/',
    noun: 'question',
    fields: [
      { key: 'q', label: 'Question', kind: 'text', required: true },
      { key: 'options', label: 'Answer options', kind: 'lines', required: true, hint: 'One option per line, 2 to 6.' },
      { key: 'answer', label: 'Correct option number', kind: 'index', required: true, hint: '1 = the first option.' },
      { key: 'why', label: 'Explanation shown after answering', kind: 'text' },
    ],
    title: (r) => String(r.q),
    sub: (r) => `${(r.options as string[]).length} options · answer: ${(r.options as string[])[Number(r.answer)] ?? '?'}`,
    blank: { q: '', options: [], answer: 0, why: '' },
  },
  {
    key: 'riddles',
    label: 'Riddles',
    path: 'admin/learning/riddles/',
    noun: 'riddle',
    fields: [
      { key: 'q', label: 'Riddle', kind: 'text', required: true },
      { key: 'answers', label: 'Accepted answers', kind: 'lines', required: true, hint: 'One per line, letters only (e.g. diya, lamp).' },
      { key: 'hint', label: 'Hint', kind: 'text' },
      { key: 'reveal', label: 'Answer text shown at the end', kind: 'text' },
    ],
    title: (r) => String(r.q),
    sub: (r) => `answers: ${(r.answers as string[]).join(', ')}`,
    blank: { q: '', answers: [], hint: '', reveal: '' },
  },
  {
    key: 'bites',
    label: 'Skill bites',
    path: 'admin/learning/skill-bites/',
    noun: 'skill bite',
    fields: [
      { key: 'title', label: 'Title', kind: 'text', required: true },
      { key: 'pillar', label: 'Pillar (e.g. Health)', kind: 'text', required: true, half: true },
      { key: 'minutes', label: 'Minutes to read', kind: 'number', half: true },
      { key: 'points', label: 'Steps', kind: 'lines', required: true, hint: 'One step per line, 1 to 8.' },
      { key: 'checkQuestion', label: 'Quick check question (optional)', kind: 'text' },
      { key: 'checkOptions', label: 'Check options', kind: 'lines', hint: 'One per line, 2 to 6 — only if there is a check question.' },
      { key: 'checkAnswer', label: 'Correct check option number', kind: 'index', hint: '1 = the first option.' },
    ],
    title: (r) => String(r.title),
    sub: (r) => `${r.pillar} · ${r.minutes ?? 3} min · ${(r.points as string[]).length} steps`,
    blank: { title: '', pillar: '', minutes: 3, points: [], checkQuestion: '', checkOptions: [], checkAnswer: 0 },
  },
  {
    key: 'manuals',
    label: 'Field manuals',
    path: 'admin/learning/manuals/',
    noun: 'manual',
    fields: [
      { key: 'title', label: 'Title', kind: 'text', required: true },
      { key: 'vol', label: 'Volume label (e.g. Vol. 07)', kind: 'text', half: true },
      { key: 'pillar', label: 'Pillar', kind: 'text', required: true, half: true },
      { key: 'minutes', label: 'Minutes to read', kind: 'number', half: true },
      { key: 'spine', label: 'Book spine colour', kind: 'color', half: true },
      { key: 'cover', label: 'Cover image (site path or https link)', kind: 'text' },
      { key: 'sections', label: 'Sections', kind: 'sections', required: true, hint: 'A heading line, then "- " lines for its points. Leave a blank line between sections.' },
    ],
    title: (r) => String(r.title),
    sub: (r) => `${r.vol || ''} ${r.pillar} · ${(r.sections as unknown[]).length} sections`,
    blank: { title: '', vol: '', pillar: '', minutes: 4, spine: '#334155', cover: '', sections: [] },
  },
  {
    key: 'paths',
    label: 'Learning paths',
    path: 'admin/learning/paths/',
    noun: 'path',
    fields: [
      { key: 'title', label: 'Title', kind: 'text', required: true },
      { key: 'cause', label: 'Cause (e.g. Health)', kind: 'text', required: true, half: true },
      { key: 'color', label: 'Colour', kind: 'color', half: true },
      { key: 'lessons', label: 'Lessons', kind: 'lines', required: true, hint: 'One lesson title per line, 1 to 30, in order.' },
    ],
    title: (r) => String(r.title),
    sub: (r) => `${r.cause} · ${(r.lessons as unknown[]).length} lessons`,
    blank: { title: '', cause: '', color: '#2563eb', lessons: [] },
  },
];

// ---- form value <-> API value
const toForm = (f: Field, v: unknown): string => {
  if (v === undefined || v === null) return '';
  switch (f.kind) {
    case 'lines':
      return (v as unknown[]).map((x) => (typeof x === 'object' && x !== null ? String((x as { title?: string }).title ?? '') : String(x))).join('\n');
    case 'index':
      return String(Number(v) + 1);
    case 'sections':
      return (v as { heading: string; points: string[] }[]).map((s) => `${s.heading}\n${s.points.map((p) => `- ${p}`).join('\n')}`).join('\n\n');
    default:
      return String(v);
  }
};

const lines = (s: string) => s.split('\n').map((x) => x.trim()).filter(Boolean);

function parseSections(s: string) {
  return s
    .split(/\n\s*\n/)
    .map((block) => lines(block))
    .filter((l) => l.length)
    .map((l) => ({ heading: l[0].replace(/^[-•*]\s*/, ''), points: l.slice(1).map((p) => p.replace(/^[-•*]\s*/, '')).filter(Boolean) }));
}

const fromForm = (f: Field, s: string): unknown => {
  switch (f.kind) {
    case 'lines':
      return lines(s);
    case 'number':
      return s === '' ? undefined : Number(s);
    case 'index':
      return s === '' ? 0 : Math.max(0, Number(s) - 1);
    case 'sections':
      return parseSections(s);
    default:
      return s.trim();
  }
};

function TabEditor({ tab, notify }: { tab: Tab; notify: (m: string) => void }) {
  const { data, loading, error, reload } = useAdminData(() => aGet(tab.path, { pageSize: 100 }), [tab.key]);
  const list = rows<Row>(data);
  const [editing, setEditing] = useState<Row | 'new' | null>(null);
  const [form, setForm] = useState<Record<string, string>>({});
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(false);

  const open = (r: Row | 'new') => {
    const base = r === 'new' ? tab.blank : r;
    setForm(Object.fromEntries(tab.fields.map((f) => [f.key, toForm(f, base[f.key])])));
    setEditing(r);
    setProblem('');
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setProblem('');
    try {
      const body: Record<string, unknown> = {};
      tab.fields.forEach((f) => {
        const v = fromForm(f, form[f.key] ?? '');
        if (v !== undefined) body[f.key] = v;
      });
      if (editing === 'new') await aPost(tab.path, body);
      else if (editing) await aPatch(`${tab.path}${editing.id}/`, body);
      notify(editing === 'new' ? `New ${tab.noun} added.` : `${tab.noun[0].toUpperCase()}${tab.noun.slice(1)} saved.`);
      setEditing(null);
      reload();
    } catch (err) {
      setProblem(errorMessage(err, 'Could not save.'));
    } finally {
      setBusy(false);
    }
  };

  const toggle = async (r: Row) => {
    try {
      await aPatch(`${tab.path}${r.id}/`, { isActive: !(r.isActive ?? true) });
      notify(r.isActive === false ? 'Shown to members again.' : 'Hidden from members.');
      reload();
    } catch (err) {
      notify(errorMessage(err));
    }
  };

  const remove = async (r: Row) => {
    if (!window.confirm(`Delete this ${tab.noun}? Members will no longer see it.`)) return;
    try {
      await aDelete(`${tab.path}${r.id}/`);
      notify(`${tab.noun[0].toUpperCase()}${tab.noun.slice(1)} deleted.`);
      reload();
    } catch (err) {
      notify(errorMessage(err));
    }
  };

  if (editing) {
    return (
      <form className="card ap-card" onSubmit={save} style={{ maxWidth: 720 }}>
        <h3>{editing === 'new' ? `Add a ${tab.noun}` : `Edit ${tab.noun}`}</h3>
        {tab.fields.map((f) => {
          const common = { value: form[f.key] ?? '', onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setForm({ ...form, [f.key]: e.target.value }) };
          return (
            <label key={f.key}>
              <span>
                {f.label}
                {f.required ? ' *' : ''}
              </span>
              {f.kind === 'lines' || f.kind === 'sections' ? (
                <textarea rows={f.kind === 'sections' ? 9 : 4} {...common} required={f.required} />
              ) : f.kind === 'color' ? (
                <input type="color" {...common} />
              ) : (
                <input type={f.kind === 'number' || f.kind === 'index' ? 'number' : 'text'} min={f.kind === 'index' ? 1 : undefined} {...common} required={f.required} />
              )}
              {f.hint && <small className="tm-hint">{f.hint}</small>}
            </label>
          );
        })}
        {problem && <p className="ap-error">{problem}</p>}
        <div style={{ display: 'flex', gap: 8 }}>
          <button className="btn btn-primary" disabled={busy}>
            {busy ? 'Saving…' : 'Save'}
          </button>
          <button type="button" className="btn btn-outline" onClick={() => setEditing(null)}>
            Cancel
          </button>
        </div>
      </form>
    );
  }

  return (
    <div className="card ap-card ap-list">
      <div className="tm-toolbar">
        <h3>
          {tab.label} ({list.length})
        </h3>
        <button className="btn btn-primary btn-sm" onClick={() => open('new')}>
          <Plus size={14} /> Add {tab.noun}
        </button>
      </div>
      {loading && <p className="ap-muted">Loading…</p>}
      {error && <p className="ap-error">{error}</p>}
      {!loading && list.length === 0 && <p className="ap-muted">Nothing here yet. Members see an empty tile until you add something.</p>}
      <table>
        <tbody>
          {list.map((r) => (
            <tr key={String(r.id)} className={r.isActive === false ? 'is-off' : ''}>
              <td>
                <strong>{tab.title(r)}</strong>
                <small>
                  {tab.sub(r)}
                  {r.isActive === false ? ' · hidden' : ''}
                </small>
              </td>
              <td className="ap-actions">
                <button type="button" title={r.isActive === false ? 'Show to members' : 'Hide from members'} onClick={() => void toggle(r)}>
                  {r.isActive === false ? <EyeOff size={15} /> : <Eye size={15} />}
                </button>
                <button type="button" title="Edit" onClick={() => open(r)}>
                  <Pencil size={15} />
                </button>
                <button type="button" className="is-danger" title="Delete" onClick={() => void remove(r)}>
                  <Trash2 size={15} />
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function LearningContentManager({ notify }: { notify: (m: string) => void }) {
  const [tab, setTab] = useState(TABS[0].key);
  const current = TABS.find((t) => t.key === tab) ?? TABS[0];
  return (
    <div className="md-subview">
      <div className="md-subview-header">
        <div>
          <h2>Learn & Act content</h2>
          <p>Edit what members see in the Learn & Act tab: each day’s quiz and riddle, skill bites, field manuals and learning paths. Changes reach members within a minute; every edit is logged.</p>
        </div>
      </div>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 14 }}>
        {TABS.map((t) => (
          <button key={t.key} className={`btn btn-sm ${tab === t.key ? 'btn-primary' : 'btn-outline'}`} onClick={() => setTab(t.key)}>
            {t.label}
          </button>
        ))}
      </div>
      <TabEditor key={current.key} tab={current} notify={notify} />
    </div>
  );
}
