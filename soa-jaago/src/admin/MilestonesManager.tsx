import { useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, Plus, Save, Trash2 } from 'lucide-react';
import { aGet, aPut, errorMessage, useAdminData } from './adminApi';
import './adminPanels.css';

interface Milestone {
  year: string;
  title: string;
  text: string;
}

const KEY = 'about-milestones';
const blank = (): Milestone => ({ year: '', title: '', text: '' });

/** Main admin → Our Journey: the timeline on the Our story page ("05 Our Journey"). One JSON list, up to
 * 60 entries, saved and shown in the order below. Until something is saved here, the page shows its
 * built-in placeholder timeline. */
export default function MilestonesManager({ notify }: { notify: (msg: string) => void }) {
  const section = useAdminData(() => aGet<{ saved: boolean; data: Milestone[] | null }>(`admin/site-content/${KEY}/`));
  const [items, setItems] = useState<Milestone[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const saved = section.data?.data ?? [];
    setItems(saved.length ? saved.map((m) => ({ year: m.year ?? '', title: m.title ?? '', text: m.text ?? '' })) : [blank()]);
  }, [section.data]);

  const savedItems = section.data?.data ?? [];
  const changed =
    items.length !== savedItems.length ||
    items.some((m, i) => m.year !== (savedItems[i]?.year ?? '') || m.title !== (savedItems[i]?.title ?? '') || m.text !== (savedItems[i]?.text ?? ''));

  const set = (i: number, field: keyof Milestone, value: string) =>
    setItems((list) => list.map((m, j) => (j === i ? { ...m, [field]: value } : m)));

  const add = () => setItems((list) => [...list, blank()]);
  const remove = (i: number) => setItems((list) => list.filter((_, j) => j !== i));
  const move = (i: number, d: -1 | 1) =>
    setItems((list) => {
      const j = i + d;
      if (j < 0 || j >= list.length) return list;
      const next = [...list];
      [next[i], next[j]] = [next[j], next[i]];
      return next;
    });

  const incomplete = items.some((m) => (m.year.trim() || m.title.trim() || m.text.trim()) && (!m.year.trim() || !m.title.trim() || !m.text.trim()));

  const save = async () => {
    const data = items.map((m) => ({ year: m.year.trim(), title: m.title.trim(), text: m.text.trim() })).filter((m) => m.year || m.title || m.text);
    if (data.some((m) => !m.year || !m.title || !m.text)) return setError('Fill in year, title and description for every entry, or remove the empty one.');
    setBusy(true);
    setError('');
    try {
      await aPut(`admin/site-content/${KEY}/`, { data, placeholder: false });
      section.reload();
      notify('Our Journey timeline saved. The site shows it now.');
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="md-subview">
      <div className="md-subview-header">
        <div>
          <h2>Our Journey (timeline)</h2>
          <p>
            The “Our Journey” timeline on the Our story page. Add as many milestones as you like, in the order they should appear — oldest first works well,
            but the order here is exactly the order shown. Until you save, the page keeps its placeholder timeline.
          </p>
        </div>
      </div>

      {section.error && <p className="ap-error">{section.error}</p>}
      {section.loading && <p className="ap-muted">Loading…</p>}

      <div className="card ap-card" style={{ maxWidth: 760 }}>
        <ul className="mm-list">
          {items.map((m, i) => (
            <li key={i} className="mm-row">
              <div className="mm-row-top">
                <strong className="mm-num">{i + 1}.</strong>
                <input
                  value={m.year}
                  onChange={(e) => set(i, 'year', e.target.value)}
                  placeholder="Year, e.g. 2023"
                  maxLength={40}
                  className="mm-year"
                  disabled={busy}
                />
                <input
                  value={m.title}
                  onChange={(e) => set(i, 'title', e.target.value)}
                  placeholder="Title, e.g. Where it began"
                  maxLength={120}
                  className="mm-title"
                  disabled={busy}
                />
                <div className="ap-actions">
                  <button type="button" className="btn btn-outline btn-sm" onClick={() => move(i, -1)} disabled={busy || i === 0} aria-label="Move up">
                    <ArrowUp size={15} />
                  </button>
                  <button type="button" className="btn btn-outline btn-sm" onClick={() => move(i, 1)} disabled={busy || i === items.length - 1} aria-label="Move down">
                    <ArrowDown size={15} />
                  </button>
                  <button type="button" className="btn btn-outline btn-sm" onClick={() => remove(i)} disabled={busy} aria-label={`Remove milestone ${i + 1}`}>
                    <Trash2 size={15} />
                  </button>
                </div>
              </div>
              <textarea
                value={m.text}
                onChange={(e) => set(i, 'text', e.target.value)}
                placeholder="Short description, e.g. First initiative / founding moment."
                maxLength={300}
                rows={2}
                disabled={busy}
                className="mm-text"
              />
            </li>
          ))}
        </ul>

        <button type="button" className="btn btn-outline" onClick={add} disabled={busy || items.length >= 60} style={{ marginTop: 8 }}>
          <Plus size={16} /> Add milestone
        </button>

        {incomplete && <p className="ap-muted">An entry with anything typed needs a year, title and description before saving.</p>}
        {error && <p className="ap-error">{error}</p>}
        <button className="btn btn-primary" onClick={() => void save()} disabled={busy || section.loading || !changed || incomplete} style={{ marginTop: 10 }}>
          <Save size={16} /> {busy ? 'Saving…' : 'Save timeline'}
        </button>
      </div>
    </div>
  );
}
