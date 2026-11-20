import { useEffect, useState } from 'react';
import { ArrowUp, Radio } from 'lucide-react';
import type { Discussion, Person } from '../../data/communityData';
import { ACTIVITY_VERBS } from '../../data/communityData';

const rand = (n: number) => Math.floor(Math.random() * n);
const short = (s: string, n = 46) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

interface Activity {
  id: number;
  who: Person;
  verb: string;
  title: string;
}

/**
 * Live pulse for Jaago Voices: members online (drifts gently) and a rotating line of
 * what people are doing right now. Demo data until the feed is backed by a server.
 */
export function LivePulse({ posts, people }: { posts: Discussion[]; people: Person[] }) {
  // fixed first value so the pre-rendered HTML and the first browser render agree; it starts drifting after mount
  const [online, setOnline] = useState(112);
  const [act, setAct] = useState<Activity | null>(null);

  useEffect(() => {
    const make = (): Activity => ({
      id: Date.now(),
      who: people[rand(people.length)],
      verb: ACTIVITY_VERBS[rand(ACTIVITY_VERBS.length)],
      title: posts[rand(posts.length)]?.title ?? '',
    });
    setAct(make());
    setOnline(96 + rand(40));
    const a = window.setInterval(() => setAct(make()), 3800);
    const o = window.setInterval(() => setOnline((n) => Math.max(60, n + rand(7) - 3)), 2600);
    return () => {
      window.clearInterval(a);
      window.clearInterval(o);
    };
    // posts change every few seconds (live counts); the ticker only needs a sample
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [people]);

  return (
    <section className="nb-pulse" aria-label="Live activity">
      <span className="nb-pulse__online">
        <i aria-hidden="true" />
        <b key={online} className="nb-pop">
          {online}
        </b>{' '}
        online
      </span>
      <div className="nb-pulse__ticker" aria-live="polite">
        {act && (
          <p key={act.id}>
            <img src={act.who.avatar} alt="" />
            <strong>{act.who.name.split(' ')[0]}</strong> {act.verb} <em>“{short(act.title)}”</em>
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
