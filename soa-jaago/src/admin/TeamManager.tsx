import { useState } from 'react';
import { ArrowDown, ArrowUp, Pencil, Plus, Save, Trash2, X } from 'lucide-react';
import { mediaUrl } from '../lib/api';
import { adminApi, aDelete, aGet, aPost, errorMessage, rows, useAdminData } from './adminApi';
import { PhotoPicker } from './PhotoPicker';
import './adminPanels.css';

interface Person {
  id: number;
  name: string;
  designation: string;
  group: string;
  photo: string | null;
}

/** Suggested group names (the page's original groups). The admin can type any other name to start a new group. */
const SUGGESTED_GROUPS = ['Leadership & Faculty Advisors', 'Core Committee', 'Media & Event Team'];

/** Main admin → Our team: the people shown under “Meet Our Team” on the About (Our story) page. */
export default function TeamManager({ notify }: { notify: (msg: string) => void }) {
  const { data, loading, error: loadError, reload } = useAdminData(() => aGet('admin/team/', { pageSize: 100 }));
  const people = rows<Person>(data);
  // the groups that exist, in the order the page shows them (by the first person listed in each)
  const groups = [...new Set(people.map((p) => p.group))];
  const groupNames = [...new Set([...groups, ...SUGGESTED_GROUPS])];
  const [editing, setEditing] = useState<Person | null>(null);
  const [name, setName] = useState('');
  const [designation, setDesignation] = useState('');
  const [group, setGroup] = useState('');
  const [renaming, setRenaming] = useState<{ from: string; to: string } | null>(null);
  const [photo, setPhoto] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const reset = () => {
    setEditing(null);
    setName('');
    setDesignation('');
    setGroup('');
    setPhoto(null);
    setError('');
  };

  const startEdit = (p: Person) => {
    setEditing(p);
    setName(p.name);
    setDesignation(p.designation);
    setGroup(p.group);
    setPhoto(null);
    setError('');
  };

  const run = async (fn: () => Promise<unknown>, done?: string) => {
    setError('');
    try {
      await fn();
      if (done) notify(done);
      reload();
      return true;
    } catch (e) {
      setError(errorMessage(e));
      return false;
    }
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return setError('Enter the person’s name.');
    if (!designation.trim()) return setError('Enter their designation (for example Coordinator).');
    if (!group.trim()) return setError('Choose a group, or type a new group name.');
    setBusy(true);
    const form = new FormData();
    form.append('name', name.trim());
    form.append('designation', designation.trim());
    form.append('group', group.trim());
    if (photo) form.append('photo', photo);
    const ok = editing
      ? await run(() => adminApi(`admin/team/${editing.id}/`, { method: 'PATCH', body: form, raw: true }), `${name.trim()} updated.`)
      : await run(() => adminApi('admin/team/', { method: 'POST', body: form, raw: true }), `${name.trim()} added to the team.`);
    setBusy(false);
    if (ok) reset();
  };

  const move = (i: number, d: -1 | 1) => {
    const j = i + d;
    if (j < 0 || j >= people.length) return;
    const ids = people.map((p) => p.id);
    [ids[i], ids[j]] = [ids[j], ids[i]];
    void run(() => aPost('admin/team/reorder/', { ids }));
  };

  const rename = async () => {
    if (!renaming) return;
    const to = renaming.to.trim();
    if (!to) return setError('Type the new group name.');
    if (to === renaming.from) return setRenaming(null);
    const ok = await run(() => aPost('admin/team/rename-group/', { fromName: renaming.from, to }), `Group renamed to “${to}”.`);
    if (ok) setRenaming(null);
  };

  const remove = (p: Person) => {
    if (!window.confirm(`Remove ${p.name} from the team page?`)) return;
    if (editing?.id === p.id) reset();
    void run(() => aDelete(`admin/team/${p.id}/`), `${p.name} removed.`);
  };

  return (
    <div className="md-subview">
      <div className="md-subview-header">
        <div>
          <h2>Our team</h2>
          <p>
            The people under “Meet Our Team” on the Our story page. Add a photo, name and designation and pick a group; people show in the order below within
            their group. Until you add someone, the page keeps its placeholder cards.
          </p>
        </div>
      </div>

      <div className="ap-grid">
        <form className="card ap-card" onSubmit={submit}>
          <h3>
            {editing ? <Pencil size={18} /> : <Plus size={18} />} {editing ? `Edit ${editing.name}` : 'Add a person'}
          </h3>
          <PhotoPicker file={photo} onChange={setPhoto} label={editing?.photo ? 'New photo (leave empty to keep the current one)' : 'Photo (optional)'} />
          <label>
            <span>Name *</span>
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Dr. Asha Rao" maxLength={120} />
          </label>
          <label>
            <span>Designation *</span>
            <input value={designation} onChange={(e) => setDesignation(e.target.value)} placeholder="e.g. Faculty Advisor" maxLength={120} />
          </label>
          <label>
            <span>Group * (choose one, or type a new group name)</span>
            <input list="team-groups" value={group} onChange={(e) => setGroup(e.target.value)} placeholder="e.g. Core Committee" maxLength={120} />
            <datalist id="team-groups">
              {groupNames.map((g) => (
                <option key={g} value={g} />
              ))}
            </datalist>
          </label>
          {error && <p className="ap-error">{error}</p>}
          <div style={{ display: 'flex', gap: 8 }}>
            <button className="btn btn-primary" disabled={busy}>
              {editing ? <Save size={16} /> : <Plus size={16} />} {busy ? 'Saving…' : editing ? 'Save changes' : 'Add to team'}
            </button>
            {editing && (
              <button type="button" className="btn btn-outline" onClick={reset} disabled={busy}>
                <X size={16} /> Cancel
              </button>
            )}
          </div>
        </form>

        <div className="card ap-card">
          {groups.length > 0 && (
            <>
              <h3>Groups ({groups.length})</h3>
              <ul className="ap-vid-list">
                {groups.map((g) => (
                  <li key={g}>
                    {renaming?.from === g ? (
                      <>
                        <input
                          value={renaming.to}
                          onChange={(e) => setRenaming({ from: g, to: e.target.value })}
                          maxLength={120}
                          autoFocus
                          aria-label={`New name for ${g}`}
                          style={{ flex: 1, border: '1.5px solid #e2e8f0', borderRadius: 10, padding: '8px 12px', font: 'inherit' }}
                        />
                        <div className="ap-actions">
                          <button type="button" className="btn btn-primary btn-sm" onClick={() => void rename()}>
                            <Save size={15} /> Save
                          </button>
                          <button type="button" className="btn btn-outline btn-sm" onClick={() => setRenaming(null)} aria-label="Cancel renaming">
                            <X size={15} />
                          </button>
                        </div>
                      </>
                    ) : (
                      <>
                        <div>
                          <strong>{g}</strong>
                          <span>{people.filter((p) => p.group === g).length} people</span>
                        </div>
                        <div className="ap-actions">
                          <button type="button" className="btn btn-outline btn-sm" onClick={() => setRenaming({ from: g, to: g })} aria-label={`Rename ${g}`}>
                            <Pencil size={15} /> Rename
                          </button>
                        </div>
                      </>
                    )}
                  </li>
                ))}
              </ul>
            </>
          )}
          <h3>On the page ({people.length})</h3>
          {loading && <p className="ap-muted">Loading…</p>}
          {loadError && <p className="ap-error">{loadError}</p>}
          {!loading && people.length === 0 && <p className="ap-muted">Nobody added yet — the page shows its placeholder cards.</p>}
          <ul className="ap-vid-list">
            {people.map((p, i) => (
              <li key={p.id}>
                {p.photo ? (
                  <img src={mediaUrl(p.photo)} alt="" style={{ width: 52, height: 52, objectFit: 'cover', borderRadius: '50%' }} />
                ) : (
                  <span
                    aria-hidden="true"
                    style={{ width: 52, height: 52, borderRadius: '50%', background: '#e2e8f0', color: '#475569', display: 'grid', placeItems: 'center', fontWeight: 800 }}
                  >
                    {p.name.charAt(0).toUpperCase()}
                  </span>
                )}
                <div>
                  <strong>{p.name}</strong>
                  <span>
                    {p.designation} · {p.group}
                  </span>
                </div>
                <div className="ap-actions">
                  <button type="button" className="btn btn-outline btn-sm" onClick={() => move(i, -1)} disabled={i === 0} aria-label="Move up">
                    <ArrowUp size={15} />
                  </button>
                  <button type="button" className="btn btn-outline btn-sm" onClick={() => move(i, 1)} disabled={i === people.length - 1} aria-label="Move down">
                    <ArrowDown size={15} />
                  </button>
                  <button type="button" className="btn btn-outline btn-sm" onClick={() => startEdit(p)} aria-label={`Edit ${p.name}`}>
                    <Pencil size={15} />
                  </button>
                  <button type="button" className="btn btn-outline btn-sm" onClick={() => remove(p)} aria-label={`Remove ${p.name}`}>
                    <Trash2 size={15} />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}
