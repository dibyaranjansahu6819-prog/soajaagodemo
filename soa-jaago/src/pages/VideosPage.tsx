'use client';
import { useState } from 'react';
import { ArrowUpRight, CalendarDays, Tag } from 'lucide-react';
import PublicNavbar from '../components/landing/PublicNavbar';
import YouTubeMark from '../components/ui/YouTubeMark';
import { thumbUrl } from '../data/videoLibrary';
import { useVideos } from '../lib/publicData';
import type { JaagoVideo } from '../data/videoLibrary';
import './VideosPage.css';

const CHANNEL_URL = 'https://www.youtube.com/@soajaago3577/videos';
const MIN_ROWS = 3; // empty slots keep the page laid out until the admin adds more links

function VideoRow({ v }: { v: JaagoVideo }) {
  const [playing, setPlaying] = useState(false);
  return (
    <article className="vp-row">
      <div className="vp-frame">
        {playing ? (
          <iframe
            src={`https://www.youtube-nocookie.com/embed/${v.youtubeId}?autoplay=1&rel=0`}
            title={v.title}
            allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
            referrerPolicy="strict-origin-when-cross-origin"
            allowFullScreen
          />
        ) : (
          <button type="button" className="vp-thumb" onClick={() => setPlaying(true)} aria-label={`Play video: ${v.title}`}>
            <img src={thumbUrl(v.youtubeId)} alt="" loading="lazy" />
            <span className="vp-thumb__play">
              <YouTubeMark size={72} />
            </span>
          </button>
        )}
      </div>
      <div className="vp-details">
        <div className="vp-box">
          <h2>{v.title}</h2>
        </div>
        <div className="vp-box">
          <p>{v.description}</p>
        </div>
        <div className="vp-meta">
          {v.tag && (
            <span className="vp-box vp-chip">
              <Tag size={14} /> {v.tag}
            </span>
          )}
          {v.date && (
            <span className="vp-box vp-chip">
              <CalendarDays size={14} /> {v.date}
            </span>
          )}
          <a className="vp-box vp-chip vp-chip--link" href={`https://www.youtube.com/watch?v=${v.youtubeId}`} target="_blank" rel="noreferrer">
            Watch on YouTube <ArrowUpRight size={14} />
          </a>
        </div>
      </div>
    </article>
  );
}

function EmptyRow() {
  return (
    <article className="vp-row is-empty" aria-label="Video slot — not added yet">
      <div className="vp-frame vp-frame--empty">
        <YouTubeMark size={64} muted />
        <span>Video coming soon</span>
      </div>
      <div className="vp-details">
        <div className="vp-box vp-skel vp-skel--title" />
        <div className="vp-box vp-skel vp-skel--text" />
        <div className="vp-meta">
          <span className="vp-box vp-skel vp-skel--chip" />
          <span className="vp-box vp-skel vp-skel--chip" />
        </div>
      </div>
    </article>
  );
}

/** Public video library — links are added by the main admin (Admin → Video Library). */
export default function VideosPage() {
  const { data: videos } = useVideos();
  const empties = Math.max(0, MIN_ROWS - videos.length);

  return (
    <div className="vp">
      <PublicNavbar />
      <header className="vp-hero container">
        <span className="vp-eyebrow">Watch the story</span>
        <h1>JAAGO videos</h1>
        <p>Skits, drives and stories from our volunteers — straight from the JAAGO YouTube channel.</p>
        <a className="vp-channel" href={CHANNEL_URL} target="_blank" rel="noreferrer">
          <YouTubeMark size={22} /> Open the channel <ArrowUpRight size={15} />
        </a>
      </header>
      <main className="container vp-list">
        {videos.map((v) => (
          <VideoRow key={v.id} v={v} />
        ))}
        {Array.from({ length: empties }, (_, i) => (
          <EmptyRow key={`empty-${i}`} />
        ))}
      </main>
    </div>
  );
}
