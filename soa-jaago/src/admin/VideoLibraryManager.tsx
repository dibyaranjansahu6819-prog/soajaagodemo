import { useState } from 'react';
import { Link2, Plus, Trash2, ArrowUp, ArrowDown } from 'lucide-react';
import YouTubeMark from '../components/ui/YouTubeMark';
import { parseYouTubeId, thumbUrl } from '../data/videoLibrary';
import { aDelete, aGet, aPost, errorMessage, rows, useAdminData } from './adminApi';
import './adminPanels.css';

interface VideoRow {
  id: number;
  youtubeId: string;
  title: string;
  description: string;
  tag: string;
  date: string;
}

/** Main admin → Video Library: YouTube links saved on the server and shown on the public /videos page. */
export default function VideoLibraryManager() {
  const { data, loading, error: loadError, reload } = useAdminData(() => aGet('admin/videos/', { pageSize: 100 }));
  const list = rows<VideoRow>(data);
  const [url, setUrl] = useState('');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [tag, setTag] = useState('');
  const [date, setDate] = useState('');
  const [error, setError] = useState('');

  const id = parseYouTubeId(url);

  const run = async (fn: () => Promise<unknown>) => {
    setError('');
    try {
      await fn();
      reload();
    } catch (e) {
      setError(errorMessage(e));
    }
  };

  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!id) return setError('Paste a YouTube link (youtube.com/watch?v=…, youtu.be/…, or a Shorts link).');
    if (!title.trim()) return setError('Give the video a title.');
    await run(() => aPost('admin/videos/', { youtubeUrl: url.trim(), title: title.trim(), description: description.trim(), tag: tag.trim(), date: date.trim() }));
    setUrl('');
    setTitle('');
    setDescription('');
    setTag('');
    setDate('');
  };

  const move = (i: number, d: -1 | 1) => {
    const j = i + d;
    if (j < 0 || j >= list.length) return;
    const ids = list.map((v) => v.id);
    [ids[i], ids[j]] = [ids[j], ids[i]];
    void run(() => aPost('admin/videos/reorder/', { ids }));
  };

  return (
    <div className="md-subview">
      <div className="md-subview-header">
        <div>
          <h2>Video Library</h2>
          <p>Add YouTube links for the public “Explore more videos” page. The newest link shows first; reorder or remove any time.</p>
        </div>
      </div>

      <div className="ap-grid">
        <form className="card ap-card" onSubmit={add}>
          <h3>
            <Link2 size={18} /> Add a video link
          </h3>
          <label>
            <span>YouTube link</span>
            <input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://youtu.be/…" />
          </label>
          <div className="ap-vid-preview">{id ? <img src={thumbUrl(id)} alt="" /> : <YouTubeMark size={54} muted />}</div>
          <label>
            <span>Title</span>
            <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Plantation drive 2026" />
          </label>
          <label>
            <span>Short description</span>
            <textarea rows={3} value={description} onChange={(e) => setDescription(e.target.value)} placeholder="One or two lines about the video" />
          </label>
          <div className="ap-vid-row">
            <label>
              <span>Tag</span>
              <input value={tag} onChange={(e) => setTag(e.target.value)} placeholder="e.g. Environment" />
            </label>
            <label>
              <span>Year / date</span>
              <input value={date} onChange={(e) => setDate(e.target.value)} placeholder="e.g. 2026" />
            </label>
          </div>
          {error && <p className="ap-error">{error}</p>}
          <button className="btn btn-primary">
            <Plus size={16} /> Add to library
          </button>
        </form>

        <div className="card ap-card">
          <h3>
            <YouTubeMark size={22} /> In the library ({list.length})
          </h3>
          {loading && <p className="ap-muted">Loading…</p>}
          {loadError && <p className="ap-error">{loadError}</p>}
          {!loading && list.length === 0 && <p className="ap-muted">No videos yet — the public page shows empty slots until you add one.</p>}
          <ul className="ap-vid-list">
            {list.map((v, i) => (
              <li key={v.id}>
                <img src={thumbUrl(v.youtubeId)} alt="" />
                <div>
                  <strong>{v.title}</strong>
                  <span>{[v.tag, v.date].filter(Boolean).join(' · ') || v.youtubeId}</span>
                </div>
                <div className="ap-actions">
                  <button type="button" className="btn btn-outline btn-sm" onClick={() => move(i, -1)} disabled={i === 0} aria-label="Move up">
                    <ArrowUp size={15} />
                  </button>
                  <button type="button" className="btn btn-outline btn-sm" onClick={() => move(i, 1)} disabled={i === list.length - 1} aria-label="Move down">
                    <ArrowDown size={15} />
                  </button>
                  <button type="button" className="btn btn-outline btn-sm" onClick={() => run(() => aDelete(`admin/videos/${v.id}/`))} aria-label={`Remove ${v.title}`}>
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
