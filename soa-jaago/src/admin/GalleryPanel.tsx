// Main admin → Submission Gallery: upload photos shown in the landing-page dome and on /gallery.
// Photos are saved on the server (admin/gallery/); the public pages read them from there.
import { useState } from 'react';
import { Upload } from 'lucide-react';
import { adminApi, aDelete, aGet, aPatch, errorMessage, rows, useAdminData } from './adminApi';
import { mediaUrl } from '../lib/api';

type Placement = 'both' | 'dome' | 'page';

const PLACEMENTS: { value: Placement; label: string }[] = [
  { value: 'both', label: 'Both — landing dome and gallery page' },
  { value: 'dome', label: 'Landing page dome only' },
  { value: 'page', label: 'Gallery page only (View Submission Gallery)' },
];

interface GalleryRow {
  id: number;
  image: string | null;
  imageUrl: string;
  title: string;
  category: string;
  event: string;
  year: number | null;
  description: string;
  placement: Placement;
}

const CATEGORIES = ['Education', 'Environment', 'Health', 'Community', 'Cleanliness', 'Social Care', 'Rural Outreach', 'Youth Action', 'Relief', 'Awareness'];
const MAX_BYTES = 5 * 1024 * 1024;

export default function GalleryPanel({ notify }: { notify: (msg: string) => void }) {
  const { data, loading, error, reload } = useAdminData(() => aGet('admin/gallery/', { pageSize: 100 }));
  const list = rows<GalleryRow>(data);
  const [file, setFile] = useState<{ blob: File; url: string } | null>(null);
  const [problem, setProblem] = useState('');
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState('Education');
  const [event, setEvent] = useState('');
  const [year, setYear] = useState(String(new Date().getFullYear()));
  const [description, setDescription] = useState('');
  const [placement, setPlacement] = useState<Placement>('both');
  const [busy, setBusy] = useState(false);

  const pick = (f: File | undefined) => {
    setProblem('');
    if (!f) return;
    if (!f.type.startsWith('image/')) return setProblem('Choose an image file (JPG, PNG or WebP).');
    if (f.size > MAX_BYTES) return setProblem('The image must be 5 MB or smaller.');
    if (file) URL.revokeObjectURL(file.url);
    setFile({ blob: f, url: URL.createObjectURL(f) });
  };

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!file) return setProblem('Choose a photo to upload.');
    setBusy(true);
    setProblem('');
    try {
      const form = new FormData();
      form.append('image', file.blob);
      form.append('title', title.trim());
      form.append('category', category);
      form.append('placement', placement);
      if (event.trim()) form.append('event', event.trim());
      if (year) form.append('year', year);
      if (description.trim()) form.append('description', description.trim());
      await adminApi('admin/gallery/', { method: 'POST', body: form, raw: true });
      notify(`“${title.trim()}” is now in the Submission Gallery.`);
      if (file) URL.revokeObjectURL(file.url);
      setFile(null);
      setTitle('');
      setEvent('');
      setDescription('');
      reload();
    } catch (err) {
      setProblem(errorMessage(err, 'Could not upload the photo.'));
    } finally {
      setBusy(false);
    }
  };

  const setWhere = async (g: GalleryRow, next: Placement) => {
    try {
      await aPatch(`admin/gallery/${g.id}/`, { placement: next });
      notify(`“${g.title}” now shows ${PLACEMENTS.find((p) => p.value === next)?.label.toLowerCase()}.`);
      reload();
    } catch (err) {
      notify(errorMessage(err));
    }
  };

  const remove = async (g: GalleryRow) => {
    if (!window.confirm(`Remove “${g.title}” from the gallery?`)) return;
    try {
      await aDelete(`admin/gallery/${g.id}/`);
      notify('Photo removed.');
      reload();
    } catch (err) {
      notify(errorMessage(err));
    }
  };

  return (
    <div className="md-subview">
      <div className="md-subview-header">
        <div>
          <h2>Submission Gallery</h2>
          <p>Photos shown in the landing-page dome and on /gallery, grouped by event and year. New photos appear on the site within a minute.</p>
        </div>
      </div>
      <div className="ad-two-col">
        <form className="card ad-panel" onSubmit={submit}>
          <h3 className="md-card-title">Add a photo</h3>
          <label className="la-dropzone" style={{ margin: '12px 0' }}>
            <input type="file" accept="image/*" hidden onChange={(e) => pick(e.target.files?.[0])} />
            {file ? <img src={file.url} alt="" style={{ maxWidth: '100%', maxHeight: 180, borderRadius: 8 }} /> : <Upload size={28} color="#c2410c" />}
            <span className="la-dropzone-text">{file ? file.blob.name : 'Click to choose a photo'}</span>
            <span className="la-dropzone-hint">JPG, PNG or WebP, up to 5 MB</span>
          </label>
          {problem && (
            <p role="alert" style={{ color: '#b91c1c', marginBottom: 10 }}>
              {problem}
            </p>
          )}
          <input className="la-input" style={{ marginBottom: 10 }} placeholder="Title (e.g. Plantation drive, Chandaka)" value={title} onChange={(e) => setTitle(e.target.value)} required />
          <div style={{ display: 'flex', gap: 10, marginBottom: 10 }}>
            <select className="ad-select" value={category} onChange={(e) => setCategory(e.target.value)}>
              {CATEGORIES.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
            <input className="la-input" type="number" min={1990} max={2100} style={{ width: 110 }} value={year} onChange={(e) => setYear(e.target.value)} aria-label="Year" />
          </div>
          <input className="la-input" style={{ marginBottom: 10 }} placeholder="Event name (groups photos on /gallery)" value={event} onChange={(e) => setEvent(e.target.value)} />
          <label style={{ fontSize: 13, fontWeight: 600, display: 'block', marginBottom: 6 }}>Where should it show?</label>
          <select className="ad-select" style={{ marginBottom: 10 }} value={placement} onChange={(e) => setPlacement(e.target.value as Placement)}>
            {PLACEMENTS.map((p) => (
              <option key={p.value} value={p.value}>
                {p.label}
              </option>
            ))}
          </select>
          <textarea className="ad-textarea" rows={2} style={{ marginBottom: 14 }} placeholder="Caption (optional)" value={description} onChange={(e) => setDescription(e.target.value)} />
          <button className="btn btn-primary" style={{ width: '100%' }} disabled={busy}>
            {busy ? 'Uploading…' : 'Upload to the gallery'}
          </button>
        </form>

        <div className="card ad-panel">
          <h3 className="md-card-title">In the gallery ({list.length})</h3>
          {loading && <p style={{ padding: 8, color: '#64748b' }}>Loading…</p>}
          {error && (
            <p role="alert" style={{ padding: 8, color: '#b91c1c' }}>
              {error}
            </p>
          )}
          {!loading && list.length === 0 && <p style={{ color: '#94a3b8', marginTop: 12 }}>No photos yet — add the first one.</p>}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(130px, 1fr))', gap: 12, marginTop: 12 }}>
            {list.map((g) => (
              <figure key={g.id} style={{ margin: 0 }}>
                <img src={mediaUrl(g.image || g.imageUrl)} alt={g.title} style={{ width: '100%', aspectRatio: '4/3', objectFit: 'cover', borderRadius: 8 }} />
                <figcaption style={{ fontSize: 12, marginTop: 4 }}>
                  <strong>{g.title}</strong>
                  <br />
                  <span style={{ color: '#64748b' }}>
                    {g.category}
                    {g.year ? ` · ${g.year}` : ''}
                  </span>
                  <br />
                  <select className="ad-select" style={{ marginTop: 4, fontSize: 11 }} value={g.placement} onChange={(e) => void setWhere(g, e.target.value as Placement)} aria-label={`Where to show ${g.title}`}>
                    <option value="both">Dome + page</option>
                    <option value="dome">Dome only</option>
                    <option value="page">Page only</option>
                  </select>
                  <br />
                  <button type="button" className="btn btn-danger btn-sm" style={{ marginTop: 4 }} onClick={() => void remove(g)}>
                    Remove
                  </button>
                </figcaption>
              </figure>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
