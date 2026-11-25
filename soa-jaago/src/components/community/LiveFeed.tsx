import { useEffect, useState } from 'react';
import { ArrowUp, Radio } from 'lucide-react';
import type { Discussion } from '../../data/communityData';
import { voices } from '../../member/voices';
import { mediaUrl } from '../../lib/api';

type Pulse = Awaited<ReturnType<typeof voices.pulse>>;
const short = (s: string, n = 46) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

/**
 * Live pulse for Jaago Voices: real numbers from the server (members writing today, posts and replies today)
 * and a rotating line of what people did most recently. Refreshed every 30 seconds.
 */
export function LivePulse() {
  const [pulse, setPulse] = useState<Pulse | null>(null);
  const [i, setI] = useState(0);

  useEffect(() => {
    let alive = true;
    const load = () => voices.pulse().then((p) => alive && setPulse(p)).catch(() => undefined);
    void load();
    const id = window.setInterval(() => !document.hidden && void load(), 30000);
    return () => {
      alive = false;
      window.clearInterval(id);
    };
  }, []);

  const recent = pulse?.recent ?? [];
  useEffect(() => {
    if (recent.length < 2) return;
    const id = window.setInterval(() => setI((n) => n + 1), 3800);
    return () => window.clearInterval(id);
  }, [recent.length]);
  const act = recent.length ? recent[i % recent.length] : null;

  return (
    <section className="nb-pulse" aria-label="Live activity">
      <span className="nb-pulse__online">
        <i aria-hidden="true" />
        <b className="nb-pop">{pulse?.writingToday ?? 0}</b> writing today · {pulse?.postsToday ?? 0} posts · {pulse?.repliesToday ?? 0} replies
      </span>
      <div className="nb-pulse__ticker" aria-live="polite">
        {act && (
          <p key={`${i}-${act.title}`}>
            <img src={mediaUrl(act.avatar) || '/images/jaago-logo.png'} alt="" />
            <strong>{act.who.split(' ')[0]}</strong> {act.verb} <em>“{short(act.title)}”</em>
          </p>
        )}
      </div>
      <span className="nb-pulse__live">
        <Radio size={14} strokeWidth={2.6} /> LIVE
      </span>
    </section>
  );
}

/** X-style pill: new posts arrived while you were reading. */
export function NewPostsPill({ posts, onShow }: { posts: Discussion[]; onShow: () => void }) {
  if (!posts.length) return null;
  return (
    <button type="button" className="nb-newposts" onClick={onShow}>
      <ArrowUp size={16} strokeWidth={2.8} />
      <span className="nb-newposts__faces" aria-hidden="true">
        {posts.slice(0, 3).map((p) => (
          <img key={p.id} src={p.avatar} alt="" />
        ))}
      </span>
      {posts.length} new post{posts.length === 1 ? '' : 's'}
    </button>
  );
}
