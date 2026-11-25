// Main admin → Map & impact: the pins and themes of the landing-page impact map, extra located markers, and the
// monthly growth chart. Everything is saved on the server (admin/initiatives, pillars, map-markers, growth) and the
// public pages pick it up within a minute.
import { useState } from 'react';
import { MapContainer, TileLayer, CircleMarker, useMapEvents } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import { Plus, Pencil, Trash2 } from 'lucide-react';
import { aDelete, aGet, aPatch, aPost, errorMessage, rows, useAdminData } from './adminApi';
import './adminPanels.css';

type Row = Record<string, unknown> & { id: number | string };
type Kind = 'text' | 'textarea' | 'number' | 'color' | 'select' | 'month';
interface Field {
  key: string;
  label: string;
  kind: Kind;
  required?: boolean;
  hint?: string;
  options?: { value: string; label: string }[];
  /** the field cannot be changed once the row exists */
  lockedOnEdit?: boolean;
}
interface Cfg {
  key: string;
  label: string;
  noun: string;
  path: string;
  fields: Field[];
  /** the form also shows a clickable map that sets `lat` and `lng` */
  picker?: boolean;
  title: (r: Row) => string;
  sub: (r: Row) => string;
  blank: Record<string, unknown>;
}

const CENTER: [number, number] = [20.2961, 85.8245]; // Bhubaneswar

/** A small map: click anywhere to move the pin. The latitude and longitude boxes follow along. */
function LocationPicker({ lat, lng, onPick }: { lat: number | null; lng: number | null; onPick: (lat: number, lng: number) => void }) {
  function Clicks() {
    useMapEvents({ click: (e) => onPick(Number(e.latlng.lat.toFixed(6)), Number(e.latlng.lng.toFixed(6))) });
    return null;
  }
  const has = lat !== null && lng !== null && Number.isFinite(lat) && Number.isFinite(lng);
  return (
    <div style={{ marginBottom: 12 }}>
      <div style={{ height: 240, borderRadius: 10, overflow: 'hidden', border: '1px solid #e2e8f0' }}>
        <MapContainer center={has ? [lat as number, lng as number] : CENTER} zoom={has ? 13 : 11} style={{ height: '100%', width: '100%' }}>
          <TileLayer attribution="&copy; OpenStreetMap contributors" url="https://tile.openstreetmap.org/{z}/{x}/{y}.png" />
          <Clicks />
          {has && <CircleMarker center={[lat as number, lng as number]} radius={9} pathOptions={{ color: '#c2410c', fillColor: '#f97316', fillOpacity: 0.9 }} />}
        </MapContainer>
      </div>
      <small className="tm-hint">Click the map to place the pin, or type the latitude and longitude below.</small>
    </div>
  );
}

function Editor({ cfg, notify }: { cfg: Cfg; notify: (m: string) => void }) {
  const { data, loading, error, reload } = useAdminData(() => aGet(cfg.path, { pageSize: 100 }), [cfg.key]);
  const list = rows<Row>(data);
  const [editing, setEditing] = useState<Row | 'new' | null>(null);
  const [form, setForm] = useState<Record<string, string>>({});
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(false);

  const open = (r: Row | 'new') => {
    const base = r === 'new' ? cfg.blank : r;
    const keys = [...cfg.fields.map((f) => f.key), ...(cfg.picker ? ['lat', 'lng'] : [])];
    setForm(Object.fromEntries(keys.map((k) => [k, base[k] === undefined || base[k] === null ? '' : String(base[k])])));
    setEditing(r);
    setProblem('');
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setProblem('');
    try {
      const body: Record<string, unknown> = {};
      const keys = [...cfg.fields, ...(cfg.picker ? [{ key: 'lat', kind: 'number' }, { key: 'lng', kind: 'number' }] : [])] as { key: string; kind: Kind; lockedOnEdit?: boolean }[];
      keys.forEach((f) => {
        if (f.lockedOnEdit && editing !== 'new') return;
        const v = form[f.key] ?? '';
        body[f.key] = f.kind === 'number' ? (v === '' ? undefined : Number(v)) : v.trim();
      });
      if (cfg.picker && (body.lat === undefined || body.lng === undefined)) throw new Error('Place the pin on the map (or type the latitude and longitude).');
      if (editing === 'new') await aPost(cfg.path, body);
      else if (editing) await aPatch(`${cfg.path}${editing.id}/`, body);
      notify(editing === 'new' ? `${cap(cfg.noun)} added.` : `${cap(cfg.noun)} saved.`);
      setEditing(null);
      reload();
    } catch (err) {
      setProblem(errorMessage(err, 'Could not save.'));
    } finally {
      setBusy(false);
    }
  };

  const remove = async (r: Row) => {
    if (!window.confirm(`Delete this ${cfg.noun}?`)) return;
    try {
      await aDelete(`${cfg.path}${r.id}/`);
      notify(`${cap(cfg.noun)} deleted.`);
      reload();
    } catch (err) {
      notify(errorMessage(err));
    }
  };

  if (editing) {
    const lat = form.lat === '' || form.lat === undefined ? null : Number(form.lat);
    const lng = form.lng === '' || form.lng === undefined ? null : Number(form.lng);
    return (
      <form className="card ap-card" onSubmit={save} style={{ maxWidth: 720 }}>
        <h3>{editing === 'new' ? `Add ${cfg.noun}` : `Edit ${cfg.noun}`}</h3>
        {cfg.picker && <LocationPicker lat={lat} lng={lng} onPick={(a, b) => setForm({ ...form, lat: String(a), lng: String(b) })} />}
        {cfg.picker && (
          <div style={{ display: 'flex', gap: 10 }}>
            <label style={{ flex: 1 }}>
              <span>Latitude *</span>
              <input type="number" step="any" min={-90} max={90} value={form.lat ?? ''} onChange={(e) => setForm({ ...form, lat: e.target.value })} required />
            </label>
            <label style={{ flex: 1 }}>
              <span>Longitude *</span>
              <input type="number" step="any" min={-180} max={180} value={form.lng ?? ''} onChange={(e) => setForm({ ...form, lng: e.target.value })} required />
            </label>
          </div>
        )}
        {cfg.fields.map((f) => {
          const common = { value: form[f.key] ?? '', onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => setForm({ ...form, [f.key]: e.target.value }) };
          const locked = f.lockedOnEdit && editing !== 'new';
          return (
            <label key={f.key}>
              <span>
                {f.label}
                {f.required ? ' *' : ''}
              </span>
              {f.kind === 'textarea' ? (
                <textarea rows={3} {...common} required={f.required} />
              ) : f.kind === 'select' ? (
                <select {...common} required={f.required}>
                  {(f.options ?? []).map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </select>
              ) : f.kind === 'color' ? (
                <input type="color" {...common} />
              ) : f.kind === 'month' ? (
                <input type="month" {...common} required={f.required} disabled={locked} />
              ) : (
                <input type={f.kind === 'number' ? 'number' : 'text'} {...common} required={f.required} disabled={locked} />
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
          {cfg.label} ({list.length})
        </h3>
        <button className="btn btn-primary btn-sm" onClick={() => open('new')}>
          <Plus size={14} /> Add {cfg.noun}
        </button>
      </div>
      {loading && <p className="ap-muted">Loading…</p>}
      {error && <p className="ap-error">{error}</p>}
      {!loading && list.length === 0 && <p className="ap-muted">Nothing here yet.</p>}
      <table>
        <tbody>
          {list.map((r) => (
            <tr key={String(r.id)}>
              <td>
                <strong>{cfg.title(r)}</strong>
                <small>{cfg.sub(r)}</small>
              </td>
              <td className="ap-actions">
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

const cap = (s: string) => s[0].toUpperCase() + s.slice(1);
const coords = (r: Row) => `${Number(r.lat).toFixed(4)}, ${Number(r.lng).toFixed(4)}`;

export default function MapManager({ notify }: { notify: (m: string) => void }) {
  const [tab, setTab] = useState('pins');
  const themes = useAdminData(() => aGet('admin/pillars/', { pageSize: 100 }), [tab]);
  const themeRows = rows<Row>(themes.data);
  const themeOptions = themeRows.map((t) => ({ value: String(t.slug), label: String(t.label) }));

  const CONFIGS: Cfg[] = [
    {
      key: 'pins',
      label: 'Map pins (initiatives)',
      noun: 'pin',
      path: 'admin/initiatives/',
      picker: true,
      fields: [
        { key: 'title', label: 'Title', kind: 'text', required: true },
        { key: 'pillar', label: 'Theme', kind: 'select', required: true, options: themeOptions, hint: themeOptions.length ? undefined : 'Create a theme first (Themes tab).' },
        { key: 'location', label: 'Place name', kind: 'text', required: true, hint: 'e.g. Sundarpada, Bhubaneswar' },
        { key: 'description', label: 'Description', kind: 'textarea', hint: 'e.g. 30 children enrolled in evening classes.' },
      ],
      title: (r) => String(r.title),
      sub: (r) => `${themeRows.find((t) => t.slug === r.pillar)?.label ?? r.pillar} · ${r.location} · ${coords(r)}`,
      blank: { title: '', pillar: themeOptions[0]?.value ?? '', location: '', description: '', lat: '', lng: '' },
    },
    {
      key: 'themes',
      label: 'Themes (map filter chips)',
      noun: 'theme',
      path: 'admin/pillars/',
      fields: [
        { key: 'slug', label: 'Short id', kind: 'text', required: true, lockedOnEdit: true, hint: 'Lower-case, no spaces (e.g. education). It cannot be changed later.' },
        { key: 'label', label: 'Name shown', kind: 'text', required: true },
        { key: 'color', label: 'Colour', kind: 'color' },
        { key: 'icon', label: 'Icon (one symbol)', kind: 'text', hint: 'e.g. ✳ ✿ ＋ ⌂' },
        { key: 'order', label: 'Position', kind: 'number', hint: 'Lower numbers come first.' },
      ],
      title: (r) => `${r.icon ?? ''} ${r.label}`,
      sub: (r) => `id: ${r.slug} · ${r.color}`,
      blank: { slug: '', label: '', color: '#2563eb', icon: '', order: 0 },
    },
    {
      key: 'markers',
      label: 'Extra located points (map markers)',
      noun: 'marker',
      path: 'admin/map-markers/',
      picker: true,
      fields: [
        { key: 'title', label: 'Title', kind: 'text', required: true },
        { key: 'type', label: 'Type', kind: 'text', required: true, hint: 'e.g. Education, Health, Environment' },
        { key: 'details', label: 'Details', kind: 'textarea' },
      ],
      title: (r) => String(r.title),
      sub: (r) => `${r.type} · ${coords(r)}`,
      blank: { title: '', type: '', details: '', lat: '', lng: '' },
    },
    {
      key: 'growth',
      label: 'Monthly growth numbers',
      noun: 'month',
      path: 'admin/growth/',
      fields: [
        { key: 'period', label: 'Month', kind: 'month', required: true, lockedOnEdit: true },
        { key: 'totalMembers', label: 'Total members', kind: 'number', required: true },
        { key: 'activeVolunteers', label: 'Active volunteers', kind: 'number', required: true, hint: 'Cannot be more than total members.' },
        { key: 'missions', label: 'Missions that month', kind: 'number', required: true },
      ],
      title: (r) => String(r.period),
      sub: (r) => `${r.totalMembers} members · ${r.activeVolunteers} active · ${r.missions} missions`,
      blank: { period: new Date().toISOString().slice(0, 7), totalMembers: '', activeVolunteers: '', missions: '' },
    },
  ];
  const cfg = CONFIGS.find((c) => c.key === tab) ?? CONFIGS[0];

  return (
    <div className="md-subview">
      <div className="md-subview-header">
        <div>
          <h2>Map & impact</h2>
          <p>
            The “See where change happens” map on the landing page: its pins, the theme filters, extra points, and the monthly growth chart beneath it. Changes show on the site within a minute. The growth chart also
            fills itself each month when the server runs <code>manage.py snapshot_growth</code>.
          </p>
        </div>
      </div>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 14 }}>
        {CONFIGS.map((c) => (
          <button key={c.key} className={`btn btn-sm ${tab === c.key ? 'btn-primary' : 'btn-outline'}`} onClick={() => setTab(c.key)}>
            {c.label.split(' (')[0]}
          </button>
        ))}
      </div>
      <Editor key={cfg.key} cfg={cfg} notify={notify} />
    </div>
  );
}
