import { useState } from 'react';
import { ArrowUpRight, Play, Users, Theater, HeartHandshake } from 'lucide-react';
import { applyTilt, resetTilt } from '../../lib/tilt';
import './WhatIsJaago.css';

const VIDEO_ID = 'zkwhYNRW0NA';
const CHANNEL_URL = 'https://www.youtube.com/@soajaago3577/videos';

const POINTS = [
  { icon: Users, title: 'Student-led', text: 'Run by SOA students, faculty mentors and local volunteers.' },
  { icon: HeartHandshake, title: 'Eight pillars', text: 'Education, health, environment, villages, women, de-addiction and more.' },
  { icon: Theater, title: 'Awareness through art', text: 'Skits, rallies and posters that carry the message beyond campus.' },
];

/** Landing — "What is JAAGO?" video feature. Thumbnail first; the YouTube player loads only on click. */
export default function WhatIsJaago() {
  const [playing, setPlaying] = useState(false);

  return (
    <section className="wij" id="what-is-jaago" aria-labelledby="wij-title">
      <header className="wij-head">
        <div>
          <span className="wij-eyebrow">WATCH THE STORY</span>
          <h2 id="wij-title" data-word-slide>
            What is JAAGO?
          </h2>
        </div>
        <a className="wij-cta" href={CHANNEL_URL} target="_blank" rel="noreferrer">
          Explore more videos <ArrowUpRight size={16} />
        </a>
      </header>

      <div className="wij-grid">
        <div
          className="wij-video"
          onPointerMove={(e) => {
            if (playing || e.pointerType === 'touch') return;
            applyTilt(e.currentTarget, e.clientX, e.clientY, 5);
          }}
          onPointerLeave={(e) => resetTilt(e.currentTarget)}
        >
          {playing ? (
            <iframe
              src={`https://www.youtube-nocookie.com/embed/${VIDEO_ID}?autoplay=1&rel=0`}
              title="Genesis 2K17 — a skit reflecting the work of SOA JAAGO"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
              referrerPolicy="strict-origin-when-cross-origin"
              allowFullScreen
            />
          ) : (
            <button type="button" className="wij-thumb" onClick={() => setPlaying(true)} aria-label="Play video: What is JAAGO?">
              <img
                src={`https://i.ytimg.com/vi/${VIDEO_ID}/maxresdefault.jpg`}
                onError={(e) => {
                  const img = e.currentTarget;
                  if (!img.src.includes('hqdefault')) img.src = `https://i.ytimg.com/vi/${VIDEO_ID}/hqdefault.jpg`;
                }}
                alt=""
                loading="lazy"
              />
              <span className="wij-thumb__shade" aria-hidden="true" />
              <span className="wij-play" aria-hidden="true">
                <svg viewBox="0 0 68 48" width="76" height="54">
                  <path className="wij-play__bg" d="M66.5 7.7a8.5 8.5 0 0 0-6-6C55.2.3 34 .3 34 .3s-21.2 0-26.5 1.4a8.5 8.5 0 0 0-6 6C.1 13 .1 24 .1 24s0 11 1.4 16.3a8.5 8.5 0 0 0 6 6C12.8 47.7 34 47.7 34 47.7s21.2 0 26.5-1.4a8.5 8.5 0 0 0 6-6C67.9 35 67.9 24 67.9 24s0-11-1.4-16.3z" />
                  <path d="M27 34V14l18 10z" fill="#fff" />
                </svg>
              </span>
              <span className="wij-thumb__label">
                <Play size={13} fill="currentColor" /> Genesis 2K17 · ITER
              </span>
            </button>
          )}
        </div>

        <div className="wij-copy">
          <h3>
            Awaken. Act. <span>Uplift.</span>
          </h3>
          <p className="wij-lede">
            JAAGO — “awaken” — is SOA's student movement for social change. This skit, performed at Genesis 2K17 at ITER,
            retells the work our volunteers did in villages, classrooms and hospitals in just a few months.
          </p>
          <p>
            What began as a handful of students teaching children after class has grown into a community that runs
            health camps, plantation drives, de-addiction rallies and women's skill programmes across Odisha.
          </p>
          <ul className="wij-points">
            {POINTS.map((p) => (
              <li key={p.title}>
                <span>
                  <p.icon size={18} />
                </span>
                <div>
                  <strong>{p.title}</strong>
                  <small>{p.text}</small>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}
