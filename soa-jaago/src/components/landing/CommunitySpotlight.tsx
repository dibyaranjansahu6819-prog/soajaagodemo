import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  timeAgo,
  THEME_COLORS,
  KIND_STYLES,
  DISCUSSIONS,
  type Discussion,
} from '../../data/communityData';
import { MessageSquare, Share2, Flame, CircleCheck } from 'lucide-react';
import { voices } from '../../member/voices';
import { useSession } from '../../member/memberAuth';
import { KIND_ICONS, THEME_ICONS } from '../community/voiceIcons';
import NotUpdatedBox from '../ui/NotUpdatedBox';
import { SHOW_DEMO_WHEN_EMPTY } from '../../lib/demoContent';
import './CommunitySpotlight.css';

/**
 * Community Spotlight — top 3 trending Jaago Voices discussions (last 7 days, by upvotes).
 * Cards are ideas / discussions, not user bios. Clicking opens the thread in /community.
 */
function DiscussionCard({ post, rank, demo = false }: { post: Discussion; rank: number; demo?: boolean }) {
  const navigate = useNavigate();
  const session = useSession();
  const [upvoted, setUpvoted] = useState(false);
  const [upvotes, setUpvotes] = useState(post.upvotes);
  const [shares, setShares] = useState(post.shares);
  const [notice, setNotice] = useState('');
  const theme = THEME_COLORS[post.theme];
  const kind = KIND_STYLES[post.kind];
  const KindIcon = KIND_ICONS[post.kind];
  const ThemeIcon = THEME_ICONS[post.theme];
  // the sample card has no real thread: it opens Jaago Voices itself
  const threadUrl = demo ? '/community' : `/community?post=${post.id}`;

  // voting is for signed-in members; the server returns the real score
  const toggleUpvote = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (demo) return navigate('/community');
    if (session.status !== 'in') return navigate('/login');
    const next = !upvoted;
    setUpvoted(next);
    try {
      const r = await voices.vote(post.id, next ? 1 : 0);
      setUpvotes(r.upvotes);
    } catch {
      setUpvoted(!next);
    }
  };

  const share = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (demo) return navigate('/community');
    const url = window.location.origin + threadUrl;
    try {
      if (navigator.share) {
        await navigator.share({ title: post.title, text: post.excerpt, url });
      } else if (navigator.clipboard) {
        await navigator.clipboard.writeText(url);
        setNotice('Thread link copied!');
        setTimeout(() => setNotice(''), 2200);
      }
      setShares((c) => c + 1);
    } catch {
      /* share cancelled */
    }
  };

  return (
    <article
      className="jv-spot-card"
      style={{ '--spot-theme': theme.bg, '--spot-kind': kind.bg } as React.CSSProperties}
      onClick={() => navigate(threadUrl)}
      role="link"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter') navigate(threadUrl);
      }}
      aria-label={`${post.kind}: ${post.title}`}
    >
      {notice && (
        <div className="jv-spot-notice" role="status">
          {notice}
        </div>
      )}

      <header className="jv-spot-cover" data-rank={`#${rank}`}>
        <span className="jv-spot-kind">
          <KindIcon size={13} strokeWidth={2.6} aria-hidden="true" /> {post.kind}
        </span>
        <span className="jv-spot-theme" style={{ color: theme.ink }}>
          <ThemeIcon size={13} strokeWidth={2.6} aria-hidden="true" /> {post.theme}
        </span>
        {post.resolved && <span className="jv-spot-resolved"><CircleCheck size={13} strokeWidth={2.6} aria-hidden="true" /> Resolved</span>}
      </header>

      <div className="jv-spot-body">
        <h3 className="jv-spot-title">“{post.title}”</h3>
        <p className="jv-spot-excerpt">{post.excerpt}</p>
        <div className="jv-spot-author">
          <img src={post.avatar} alt="" loading="lazy" />
          <span>
            <strong>{post.author}</strong> · {post.org}
            <em>{timeAgo(post.hoursAgo)}</em>
          </span>
        </div>
      </div>

      <div className="jv-spot-actions">
        <button
          type="button"
          className={`jv-spot-action${upvoted ? ' is-active' : ''}`}
          onClick={toggleUpvote}
          aria-pressed={upvoted}
          aria-label={`Upvote, ${upvotes} upvotes`}
        >
          <span className="jv-spot-value">▲ {upvotes}</span>
          <span className="jv-spot-label">Upvotes</span>
        </button>
        <button
          type="button"
          className="jv-spot-action"
          onClick={(e) => {
            e.stopPropagation();
            navigate(threadUrl);
          }}
          aria-label={`${post.replies} replies`}
        >
          <span className="jv-spot-value"><MessageSquare size={17} strokeWidth={2.6} aria-hidden="true" /> {post.replies}</span>
          <span className="jv-spot-label">Replies</span>
        </button>
        <button type="button" className="jv-spot-action" onClick={share} aria-label={`Share, ${shares} shares`}>
          <span className="jv-spot-value"><Share2 size={17} strokeWidth={2.6} aria-hidden="true" /> {shares}</span>
          <span className="jv-spot-label">Share</span>
        </button>
      </div>

      <span className="jv-spot-cta">JOIN THE DISCUSSION →</span>
    </article>
  );
}

export default function CommunitySpotlight() {
  const [posts, setPosts] = useState<Discussion[]>([]);
  const [loaded, setLoaded] = useState(false);
  useEffect(() => {
    voices
      .highlights()
      .then((h) => setPosts(h.spotlight))
      .catch(() => undefined)
      .finally(() => setLoaded(true));
  }, []);
  // nothing trending yet: one sample discussion, then two "Not Updated" boxes (lib/demoContent.ts)
  const demo = SHOW_DEMO_WHEN_EMPTY && loaded && posts.length === 0;
  const sample: Discussion = { ...DISCUSSIONS[0], id: 'demo-discussion-1', org: `${DISCUSSIONS[0].org} · sample` };

  return (
    <section className="jaago-community-spotlight" id="community" aria-labelledby="community-spotlight-heading">
      <div className="jaago-community-inner">
        <header className="jaago-community-heading">
          <div className="jaago-community-heading-main">
            <span className="jaago-community-eyebrow">JAAGO VOICES</span>
            <div className="jaago-community-title-row">
              <h2 id="community-spotlight-heading">Community Spotlight</h2>
              <span className="jaago-community-highlight">
                <Flame size={15} strokeWidth={2.6} aria-hidden="true" /> Trending ideas this week
              </span>
            </div>
          </div>
          <Link to="/community" className="jaago-community-view-all">
            Open Jaago Voices <span aria-hidden="true">→</span>
          </Link>
        </header>

        {loaded && posts.length === 0 && !demo && <p className="jaago-community-empty">No discussions this week yet — start one in Jaago Voices.</p>}
        <div className="jaago-community-grid">
          {posts.map((p, i) => (
            <DiscussionCard key={p.id} post={p} rank={i + 1} />
          ))}
          {demo && (
            <>
              <DiscussionCard post={sample} rank={1} demo />
              <NotUpdatedBox className="jv-spot-not-updated" hint="Trending Jaago Voices discussions appear here." />
              <NotUpdatedBox className="jv-spot-not-updated" hint="Trending Jaago Voices discussions appear here." />
            </>
          )}
        </div>
      </div>
    </section>
  );
}
