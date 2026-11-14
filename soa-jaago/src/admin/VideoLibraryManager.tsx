import { useState } from 'react';
import { Link2, Plus, Trash2, ArrowUp, ArrowDown } from 'lucide-react';
import YouTubeMark from '../components/ui/YouTubeMark';
import { loadVideos, parseYouTubeId, saveVideos, thumbUrl } from '../data/videoLibrary';
import type { JaagoVideo } from '../data/videoLibrary';
import './adminPanels.css';

/** Main admin → Video Library: paste YouTube links that appear on the public /videos page. */
export default function VideoLibraryManager() {
  const [list, setList] = useState<JaagoVideo[]>(loadVideos);
  const [url, setUrl] = useState('');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [tag, setTag] = useState('');
  const [date, setDate] = useState('');
  const [error, setError] = useState('');

  const id = parseYouTubeId(url);

  const commit = (next: JaagoVideo[]) => {
    setList(next);
    saveVideos(next);
  };

  const add = (e: React.FormEvent) => {
    e.preventDefault();
    if (!id) return setError('Paste a YouTube link (youtube.com/watch?v=…, youtu.be/…, or a Shorts link).');
    if (!title.trim()) return setError('Give the video a title.');
    if (list.some((v) => v.youtubeId === id)) return setError('This video is already in the library.');
    commit([{ id: `v-${Date.now()}`, youtubeId: id, title: title.trim(), description: description.trim(), tag: tag.trim() || undefined, date: date.trim() || undefined }, ...list]);
    setUrl('');
    setTitle('');
    setDescription('');
    setTag('');
    setDate('');
    setError('');
  };

  const move = (i: number, d: -1 | 1) => {
    const j = i + d;
    if (j < 0 || j >= list.length) return;
    const next = [...list];
    [next[i], next[j]] = [next[j], next[i]];
    commit(next);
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
          <div className="ap-vid-preview">
            {id ? <img src={thumbUrl(id)} alt="" /> : <YouTubeMark size={54} muted />}
          </div>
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
          {list.length === 0 && <p className="ap-muted">No videos yet — the public page shows empty slots until you add one.</p>}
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
                  <button type="button" className="btn btn-outline btn-sm" onClick={() => commit(list.filter((x) => x.id !== v.id))} aria-label={`Remove ${v.title}`}>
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
