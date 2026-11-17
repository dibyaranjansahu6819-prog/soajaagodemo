import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { isSignedIn, getProfile, type MemberProfile } from '../member/memberAuth';
import { impactStats } from '../member/memberImpact';
import {
  communityAccess,
  readUsage,
  addUsage,
  addReport,
  hasReported,
  acceptDisclaimer,
  readDisclaimer,
  saveTrust,
  TRUSTED_SEED,
} from '../member/communityAccess';
import { VoicesDisclaimer, VoicesAccessPanel, ReportDialog, type ReportTarget } from '../components/community/VoicesGate';
import {
  House,
  Mic,
  Users,
  Bookmark,
  FileText,
  Lightbulb,
  BookOpen,
  ChartBar,
  Search,
  Megaphone,
  ChevronDown,
  MessageSquare,
  Plus,
  LogIn,
  X,
  ArrowRight,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import PublicNavbar from '../components/landing/PublicNavbar';
import {
  FilterMenu,
  SpaceCard,
  PollCard,
  PostRow,
  CreatePostModal,
  type FilterOption,
  type NewPostInput,
} from '../components/community/VoicesWidgets';
import { LivePulse, NewPostsPill } from '../components/community/LiveFeed';
import {
  DISCUSSIONS,
  SPACES,
  POLLS,
  OFFICIAL_UPDATES,
  PEOPLE,
  COMMUNITY_GUIDELINES,
  INCOMING_POSTS,
  THEME_COLORS,
  trendingScore,
  type Discussion,
  type ThemeKey,
} from '../data/communityData';
import './CommunityPage.css';

type View = 'home' | 'spaces' | 'people' | 'saved' | 'drafts' | 'idea' | 'guidelines' | 'poll';
type SortKey = 'trending' | 'latest' | 'popular' | 'viewed';
type ThemeFilter = 'all' | ThemeKey;

const SORT_OPTIONS: FilterOption<SortKey>[] = [
  { value: 'trending', label: 'Trending', emoji: '🔥' },
  { value: 'latest', label: 'Latest', emoji: '🆕' },
  { value: 'popular', label: 'Popular', emoji: '🏆' },
  { value: 'viewed', label: 'Most Viewed', emoji: '👁' },
];

const THEME_OPTIONS: FilterOption<ThemeFilter>[] = [
  { value: 'all', label: 'All themes', emoji: '🌐' },
  ...(Object.keys(THEME_COLORS) as ThemeKey[]).map((t) => ({ value: t, label: t, emoji: THEME_COLORS[t].emoji })),
];

/** Masthead photos — the yellow box flips to the next one every 3 s. */
const H = '/images/helix/SaveClip.App_';
const MAST_PHOTOS = [
  '/images/header.png',
  `${H}572694766_18104978677625533_4176930881751211380_n.webp`,
  `${H}621644391_18119353207581621_5427761722700010897_n.webp`,
  `${H}641978589_18094323914317103_6034422064168887355_n.webp`,
  `${H}574266191_18104978689625533_8739440472249721934_n.webp`,
];

/** Two-faced card: shows face A, flips to face B, and the hidden face loads the next photo. */
function FlipPhoto() {
  const [n, setN] = useState(0);
  useEffect(() => {
    const id = window.setInterval(() => !document.hidden && setN((x) => x + 1), 3000);
    return () => window.clearInterval(id);
  }, []);
  const L = MAST_PHOTOS.length;
  const front = MAST_PHOTOS[(n % 2 === 0 ? n : n + 1) % L];
  const back = MAST_PHOTOS[(n % 2 === 1 ? n : n + 1) % L];
  return (
    <div className="nb-flip" style={{ ['--turn' as string]: `${n * 180}deg` }}>
      <div className="nb-flip__face">
        <img src={front} alt="" />
      </div>
      <div className="nb-flip__face is-back">
        <img src={back} alt="" />
      </div>
    </div>
  );
}

const VOTES_KEY = 'jaago_poll_votes';
function readPollVotes(): Record<string, string> {
  try {
    return JSON.parse(localStorage.getItem(VOTES_KEY) || '{}');
  } catch {
    return {};
  }
}

/**
 * Jaago Voices. On /community anyone can read. Inside the member dashboard (`embedded`), trusted
 * SOA JAAGO club members can post (3/day) and reply (20/day); see member/communityAccess.ts.
 */
export default function CommunityPage({
  embedded = false,
  profile: profileProp,
  offlineActivities,
  onOpenProfile,
}: {
  embedded?: boolean;
  profile?: MemberProfile | null;
  /** QR-verified offline activities; defaults to the member's verified missions and events */
  offlineActivities?: number;
  onOpenProfile?: () => void;
}) {
  const navigate = useNavigate();
  const signedIn = isSignedIn();
  const profile = profileProp ?? (signedIn ? getProfile() : null);
  // Trust can change on this page (demo vouch), so it's re-read through `trustTick`.
  const [trustTick, setTrustTick] = useState(0);
  const [disclaimerOpen, setDisclaimerOpen] = useState(() => embedded && signedIn && !readDisclaimer());
  const access = useMemo(
    () => communityAccess(embedded ? profile : null, offlineActivities ?? (profile ? impactStats(profile).missions : 0), embedded && signedIn),
    // trustTick / disclaimerOpen re-read the stored trust and disclaimer
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [embedded, profile, offlineActivities, signedIn, trustTick, disclaimerOpen]
  );
  // The public page (/community, linked from the landing page) is read-only for everyone.
  const isMember = access.canPost;
  const [reporting, setReporting] = useState<ReportTarget | null>(null);
  const [params] = useSearchParams();
  const deepLinkPost = params.get('post');

  const [view, setView] = useState<View>('home');
  const [sort, setSort] = useState<SortKey>('trending');
  const [theme, setTheme] = useState<ThemeFilter>('all');
  const [query, setQuery] = useState('');
  const [posts, setPosts] = useState<Discussion[]>(DISCUSSIONS);
  const [votes, setVotes] = useState<Record<string, -1 | 0 | 1>>({});
  const [saved, setSaved] = useState<Set<string>>(() => new Set());
  const [expanded, setExpanded] = useState<string | null>(deepLinkPost);
  const [updatesOpen, setUpdatesOpen] = useState(false);
  const [pollVotes, setPollVotes] = useState<Record<string, string>>(readPollVotes);
  const [composerOpen, setComposerOpen] = useState(false);
  const [drafts, setDrafts] = useState<NewPostInput[]>([
    { kind: 'Idea Pitch', theme: 'Environment', title: 'Seed-ball drop over Chandaka buffer zone', excerpt: '' },
    { kind: 'Question', theme: 'Health', title: 'Can we get a mobile eye-testing van?', excerpt: '' },
  ]);
  const [toast, setToast] = useState('');
  const [pollNoticeDismissed, setPollNoticeDismissed] = useState(false);
  const [mastHidden, setMastHidden] = useState(false);
  const [usage, setUsage] = useState(readUsage);
  const [loginGate, setLoginGate] = useState<string | null>(null);
  const postsLeft = Math.max(0, access.limits.posts - usage.posts);
  const repliesLeft = Math.max(0, access.limits.replies - usage.replies);
  // Live feed (demo): new posts queue up while you read; counts tick on existing posts
  const [pending, setPending] = useState<Discussion[]>([]);
  const [fresh, setFresh] = useState<string[]>([]);
  const incomingIdx = useRef(0);
  const feedRef = useRef<HTMLElement>(null);

  /** Visitors and members who aren't trusted yet see why they can't post. */
  const requireLogin = (reason: string) => {
    if (embedded && access.level !== 'visitor') {
      if (access.level === 'needs-disclaimer') return setDisclaimerOpen(true);
      setToast(
        access.level === 'not-soa'
          ? 'Posting and replying are for SOA students in the JAAGO club — you can still read and report.'
          : `To ${reason}, finish the steps in “Unlock posting” at the top of Voices.`
      );
      document.querySelector('.vg-panel')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      return;
    }
    setLoginGate(reason);
  };

  const openComposer = () => {
    if (!isMember) return requireLogin('create a post');
    if (postsLeft <= 0) {
      setToast(`You've shared ${access.limits.posts} posts today — come back tomorrow. You still have ${repliesLeft} replies.`);
      return;
    }
    setComposerOpen(true);
  };

  /** Runs before every reply: checks trust and today's reply limit, then counts the reply. */
  const beforeReply = () => {
    if (!access.canReply) {
      requireLogin('reply');
      return false;
    }
    if (repliesLeft <= 0) {
      setToast(`Daily limit reached — ${access.limits.replies} replies per day. It resets at midnight.`);
      return false;
    }
    setUsage(addUsage('replies'));
    return true;
  };

  const openReport = (t: ReportTarget) => {
    if (!access.canReport) return requireLogin('report content');
    if (hasReported(t.type, t.targetId)) return setToast('You already reported this — admins have it in their queue.');
    setReporting(t);
  };

  const sendReport = (reason: string) => {
    if (!reporting) return;
    addReport({ ...reporting, reason });
    setReporting(null);
    setToast('🚩 Reported. It’s in the admin review queue — the most-reported items are reviewed first.');
  };

  const demoVouch = () => {
    const by = TRUSTED_SEED[1];
    saveTrust({ vouchedBy: by.jaagoId, voucherName: by.name, at: new Date().toISOString() });
    setTrustTick((n) => n + 1);
    setToast(`Demo: ${by.name} vouched for you. In the live app they do this from their profile.`);
  };

  const unvotedLivePoll = POLLS.some((p) => p.status === 'LIVE' && !pollVotes[p.id]);

  // Deep link from the landing Spotlight: scroll to & expand the thread
  useEffect(() => {
    if (!deepLinkPost) return;
    const t = setTimeout(() => {
      document.getElementById(`post-${deepLinkPost}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 250);
    return () => clearTimeout(t);
  }, [deepLinkPost]);

  // X-style focus: once you scroll into the feed, the masthead (logo + search) fades and
  // zooms away (and on the public page the site navbar slides up) so posts and the sidebar
  // get the whole screen. Scrolling back up brings it back.
  useEffect(() => {
    let last = window.scrollY;
    const onScroll = () => {
      const y = window.scrollY;
      if (y < 80) setMastHidden(false);
      else if (y > last + 2) setMastHidden(true);
      else if (y < last - 6) setMastHidden(false);
      last = y;
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      document.body.classList.remove('nb-chrome-hidden');
    };
  }, [embedded]);

  useEffect(() => {
    // the site navbar only exists on the public page; the dashboard keeps its own top bar
    if (!embedded) document.body.classList.toggle('nb-chrome-hidden', mastHidden);
  }, [mastHidden, embedded]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(''), 2600);
    return () => clearTimeout(t);
  }, [toast]);

  // New posts "arrive" every ~16 s while the home feed is open
  useEffect(() => {
    if (view !== 'home') return;
    const id = window.setInterval(() => {
      if (document.hidden || incomingIdx.current >= INCOMING_POSTS.length) return;
      const next = INCOMING_POSTS[incomingIdx.current++];
      setPending((p) => [{ ...next, id: `${next.id}-${Date.now()}` }, ...p]);
    }, 16000);
    return () => window.clearInterval(id);
  }, [view]);

  // Views and upvotes tick up on a random post every few seconds
  useEffect(() => {
    const id = window.setInterval(() => {
      if (document.hidden) return;
      setPosts((list) => {
        if (!list.length) return list;
        const i = Math.floor(Math.random() * list.length);
        return list.map((p, k) =>
          k === i ? { ...p, views: p.views + 1 + Math.floor(Math.random() * 6), upvotes: p.upvotes + (Math.random() < 0.4 ? 1 : 0) } : p
        );
      });
    }, 4200);
    return () => window.clearInterval(id);
  }, []);

  const showPending = () => {
    setPosts((list) => [...pending, ...list]);
    setFresh(pending.map((p) => p.id));
    setPending([]);
    setSort('latest');
    setTheme('all');
    setQuery('');
    feedRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    window.setTimeout(() => setFresh([]), 4500);
  };

  const visiblePosts = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = posts.filter(
      (p) =>
        (theme === 'all' || p.theme === theme) &&
        (!q || `${p.title} ${p.excerpt} ${p.author}`.toLowerCase().includes(q))
    );
    const sorters: Record<SortKey, (a: Discussion, b: Discussion) => number> = {
      trending: (a, b) => trendingScore(b) - trendingScore(a),
      latest: (a, b) => a.hoursAgo - b.hoursAgo,
      popular: (a, b) => b.upvotes - a.upvotes,
      viewed: (a, b) => b.views - a.views,
    };
    return [...list].sort(sorters[sort]);
  }, [posts, theme, query, sort]);

  const castVote = (id: string, dir: -1 | 1) =>
    setVotes((v) => ({ ...v, [id]: v[id] === dir ? 0 : dir }));

  const toggleSave = (id: string) =>
    setSaved((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  const votePoll = (pollId: string, optionId: string) => {
    setPollVotes((prev) => {
      const next = { ...prev, [pollId]: optionId };
      try {
        localStorage.setItem(VOTES_KEY, JSON.stringify(next));
      } catch {
        /* ignore */
      }
      return next;
    });
    setToast('🗳 Vote counted! The poll alert is cleared.');
  };

  const publish = (p: NewPostInput) => {
    if (!isMember) return requireLogin('publish a post');
    if (postsLeft <= 0) {
      setToast(`Daily limit reached — ${access.limits.posts} posts per day. It resets at midnight.`);
      return;
    }
    setUsage(addUsage('posts'));
    const post: Discussion = {
      id: `new-${Date.now()}`,
      ...p,
      excerpt: p.excerpt || 'No details yet — reply to help shape this idea.',
      author: 'You',
      avatar: '/images/jaago-logo.png',
      org: 'JAAGO Member',
      badge: '🌱 Seedling',
      upvotes: 1,
      replies: 0,
      views: 1,
      shares: 0,
      hoursAgo: 0,
    };
    setPosts((list) => [post, ...list]);
    setComposerOpen(false);
    setView('home');
    setSort('latest');
    setTheme('all');
    setExpanded(post.id);
    setToast('🚀 Posted! It passed AI moderation and is live.');
  };

  const saveDraft = (p: NewPostInput) => {
    setDrafts((d) => [p, ...d]);
    setComposerOpen(false);
    setToast('📝 Saved to My Drafts');
  };

  const liveSpace = SPACES.find((s) => s.status === 'LIVE') ?? SPACES[0];
  const ideaOfWeek = [...posts].filter((p) => p.kind === 'Idea Pitch').sort((a, b) => b.upvotes - a.upvotes)[0];
  const livePoll = POLLS.find((p) => p.status === 'LIVE');

  const NAV: { key: View; label: string; icon: LucideIcon; count?: number; alert?: boolean }[] = [
    { key: 'home', label: 'Home', icon: House },
    { key: 'spaces', label: 'JAAGO Spaces', icon: Mic },
    { key: 'people', label: 'People Directory', icon: Users },
    { key: 'saved', label: 'Saved', icon: Bookmark, count: saved.size || undefined },
    { key: 'drafts', label: 'My Drafts', icon: FileText, count: drafts.length || undefined },
    { key: 'idea', label: 'Idea of the Week', icon: Lightbulb },
    { key: 'guidelines', label: 'Community Guidelines', icon: BookOpen },
    { key: 'poll', label: 'Polls', icon: ChartBar, alert: unvotedLivePoll },
  ];

  const renderPosts = (list: Discussion[], empty: string) =>
    list.length ? (
      <div className="nb-post-list">
        {list.map((p, i) => (
          <PostRow
            key={p.id}
            index={i}
            isNew={fresh.includes(p.id)}
            post={p}
            vote={votes[p.id] ?? 0}
            saved={saved.has(p.id)}
            expanded={expanded === p.id}
            onVote={(d) => castVote(p.id, d)}
            onSave={() => toggleSave(p.id)}
            onToggle={() => setExpanded((e) => (e === p.id ? null : p.id))}
            onReport={() => openReport({ type: 'post', targetId: p.id, excerpt: `${p.title} — ${p.excerpt}`, author: p.author })}
            canReply={access.canReply}
            onRequireLogin={() => requireLogin('reply to discussions')}
            beforeReply={beforeReply}
            onReportReply={(r) => openReport({ type: 'reply', targetId: r.id, excerpt: r.text, author: r.author })}
            lockedLabel={
              !embedded
                ? 'Sign in as a JAAGO member to join this discussion'
                : access.level === 'not-soa'
                  ? 'Replies are open to SOA JAAGO club members'
                  : 'Unlock replies — finish the steps at the top of Voices'
            }
          />
        ))}
      </div>
    ) : (
      <p className="nb-empty">{empty}</p>
    );

  return (
    <div className={`community-page nb-voices${embedded ? ' is-embedded' : ''}`}>
      {!embedded && <PublicNavbar />}

      {/* ── Masthead ── */}
      <header className={`nb-mast${mastHidden ? ' is-hidden' : ''}`}>
        <div className="nb-mast__inner">
          <div className="nb-mast__brand">
            <div className="nb-logo" aria-label="JAAGO Voices">
              <span>JAAGO</span>
              <span>VOICES</span>
            </div>
            <span className="nb-burst-lines" aria-hidden="true" />
            <p className="nb-mast__tag">
              Ideas worth sharing.
              <br />
              Voices worth hearing.
              <br />
              Actions worth taking.
            </p>
          </div>

          <label className="nb-search">
            <Search size={20} strokeWidth={2.6} />
            <input
              type="search"
              placeholder="Search discussions, ideas, people…"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                if (view !== 'home') setView('home');
              }}
            />
          </label>

          <div className="nb-mast__photo" aria-hidden="true">
            <FlipPhoto />
            <span className="nb-mast__stripes" />
          </div>
        </div>
      </header>

      <div className="nb-layout">
        {/* ── Sidebar ── */}
        <aside className="nb-side" aria-label="Jaago Voices sections">
          <nav>
            {NAV.map((n) => {
              const Icon = n.icon;
              return (
                <button
                  key={n.key}
                  type="button"
                  className={`nb-side__item${view === n.key ? ' is-active' : ''}${n.alert ? ' has-alert' : ''}`}
                  onClick={() => setView(n.key)}
                  aria-current={view === n.key ? 'page' : undefined}
                >
                  <Icon size={20} strokeWidth={2.2} />
                  <span>
                    {n.label}
                    {n.count ? ` (${n.count})` : ''}
                  </span>
                  {n.alert && <span className="nb-alert-dot" aria-label="Live poll waiting for your vote" />}
                </button>
              );
            })}
          </nav>
        </aside>

        {/* ── Main column ── */}
        <main className="nb-main">
          {embedded && (
            <VoicesAccessPanel
              access={access}
              profile={profile}
              postsLeft={postsLeft}
              repliesLeft={repliesLeft}
              onOpenDisclaimer={() => setDisclaimerOpen(true)}
              onOpenProfile={onOpenProfile}
              onDemoVouch={demoVouch}
            />
          )}
          {view === 'home' && (
            <>
              <LivePulse posts={posts} people={PEOPLE} />

              {/* Official updates */}
              <section className={`nb-updates${updatesOpen ? ' is-open' : ''}`}>
                <button type="button" className="nb-updates__bar" onClick={() => setUpdatesOpen((o) => !o)} aria-expanded={updatesOpen}>
                  <Megaphone size={20} strokeWidth={2.4} />
                  <strong>Official Updates ({OFFICIAL_UPDATES.length})</strong>
                  <span className="nb-updates__toggle">
                    {updatesOpen ? 'Tap to collapse' : 'Tap to expand'} <ChevronDown size={16} />
                  </span>
                </button>
                {updatesOpen && (
                  <ul className="nb-updates__list">
                    {OFFICIAL_UPDATES.map((u) => (
                      <li key={u.id}>
                        <strong>{u.title}</strong>
                        <span>{u.body}</span>
                        <em>{u.date}</em>
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              {/* Live space */}
              <section className="nb-block">
                <h2 className="nb-block__head nb-block__head--yellow">
                  <Mic size={20} strokeWidth={2.6} /> JAAGO SPACES — {liveSpace.status === 'LIVE' ? 'LIVE NOW' : 'UP NEXT'}
                </h2>
                <div className="nb-block__body">
                  <SpaceCard space={liveSpace} />
                </div>
              </section>

              {/* Discussions */}
              <section className="nb-block nb-feed" ref={feedRef}>
                <NewPostsPill posts={pending} onShow={showPending} />
                <h2 className="nb-block__head nb-block__head--yellow">
                  <MessageSquare size={20} strokeWidth={2.6} /> COMMUNITY DISCUSSIONS
                </h2>
                <div className="nb-block__body">
                  <div className="nb-filters">
                    <FilterMenu name="Sort" value={sort} options={SORT_OPTIONS} onChange={setSort} />
                    <FilterMenu name="Theme" value={theme} options={THEME_OPTIONS} onChange={setTheme} />
                    <span className="nb-filters__count">{visiblePosts.length} posts</span>
                  </div>
                  {renderPosts(visiblePosts, 'No posts match — try another theme or search.')}
                </div>
              </section>
            </>
          )}

          {view === 'spaces' && (
            <section className="nb-block">
              <h2 className="nb-block__head nb-block__head--yellow">
                <Mic size={20} strokeWidth={2.6} /> JAAGO SPACES
              </h2>
              <div className="nb-block__body nb-stack">
                {SPACES.map((s) => (
                  <SpaceCard key={s.id} space={s} compact />
                ))}
              </div>
            </section>
          )}

          {view === 'poll' && (
            <section className="nb-block nb-block--plain">
              <h2 className="nb-page-title">📊 Community Polls</h2>
              <div className="nb-poll-grid">
                {POLLS.map((p) => (
                  <PollCard key={p.id} poll={p} votedOption={pollVotes[p.id]} onVote={votePoll} />
                ))}
              </div>
            </section>
          )}

          {view === 'saved' && (
            <section className="nb-block">
              <h2 className="nb-block__head nb-block__head--purple">
                <Bookmark size={20} strokeWidth={2.6} /> SAVED POSTS
              </h2>
              <div className="nb-block__body">
                {renderPosts(
                  posts.filter((p) => saved.has(p.id)),
                  'Nothing saved yet — tap “Save” on any discussion to keep it here.'
                )}
              </div>
            </section>
          )}

          {view === 'drafts' && (
            <section className="nb-block">
              <h2 className="nb-block__head nb-block__head--purple">
                <FileText size={20} strokeWidth={2.6} /> MY DRAFTS
              </h2>
              <div className="nb-block__body nb-stack">
                {drafts.length === 0 && <p className="nb-empty">No drafts.</p>}
                {drafts.map((d, i) => (
                  <div key={`${d.title}-${i}`} className="nb-draft">
                    <div>
                      <span className="nb-chip">{d.kind}</span> <span className="nb-chip">{d.theme}</span>
                      <strong>{d.title}</strong>
                    </div>
                    <div className="nb-draft__actions">
                      <button
                        type="button"
                        className="nb-btn nb-btn--blue nb-btn--sm"
                        onClick={() => {
                          setDrafts((all) => all.filter((_, j) => j !== i));
                          publish(d);
                        }}
                      >
                        Publish
                      </button>
                      <button
                        type="button"
                        className="nb-btn nb-btn--ghost nb-btn--sm"
                        onClick={() => setDrafts((all) => all.filter((_, j) => j !== i))}
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {view === 'idea' && ideaOfWeek && (
            <section className="nb-block">
              <h2 className="nb-block__head nb-block__head--yellow">
                <Lightbulb size={20} strokeWidth={2.6} /> IDEA OF THE WEEK
              </h2>
              <div className="nb-block__body">
                <div className="nb-idea">
                  <span className="nb-idea__crown" aria-hidden="true">
                    💡
                  </span>
                  <h3>“{ideaOfWeek.title}”</h3>
                  <p>{ideaOfWeek.excerpt}</p>
                  <p className="nb-idea__by">
                    by <strong>{ideaOfWeek.author}</strong> · {ideaOfWeek.org} · ▲ {ideaOfWeek.upvotes}
                  </p>
                  <button
                    type="button"
                    className="nb-btn nb-btn--blue"
                    onClick={() => {
                      setView('home');
                      setExpanded(ideaOfWeek.id);
                      setTimeout(
                        () => document.getElementById(`post-${ideaOfWeek.id}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' }),
                        80
                      );
                    }}
                  >
                    Join the thread →
                  </button>
                </div>
              </div>
            </section>
          )}

          {view === 'people' && (
            <section className="nb-block">
              <h2 className="nb-block__head nb-block__head--purple">
                <Users size={20} strokeWidth={2.6} /> PEOPLE DIRECTORY
              </h2>
              <div className="nb-block__body nb-people">
                {PEOPLE.map((p) => (
                  <div key={p.id} className="nb-person">
                    <img src={p.avatar} alt="" loading="lazy" />
                    <strong>{p.name}</strong>
                    <span>{p.org}</span>
                    <span className="nb-chip">{p.badge}</span>
                  </div>
                ))}
              </div>
            </section>
          )}

          {view === 'guidelines' && (
            <section className="nb-block">
              <h2 className="nb-block__head nb-block__head--purple">
                <BookOpen size={20} strokeWidth={2.6} /> COMMUNITY GUIDELINES
              </h2>
              <ol className="nb-block__body nb-rules">
                {COMMUNITY_GUIDELINES.map((g) => (
                  <li key={g}>{g}</li>
                ))}
              </ol>
            </section>
          )}
        </main>

      </div>

      {/* Live-poll nudge: floats in from the top until the member votes or dismisses it */}
      {livePoll && unvotedLivePoll && !pollNoticeDismissed && view !== 'poll' && (
        <div className={`nb-poll-notice${mastHidden ? ' is-raised' : ''}`} role="status">
          <span className="nb-poll-notice__icon" aria-hidden="true">
            <ChartBar size={18} strokeWidth={2.6} />
            <span className="nb-poll-notice__ping" />
          </span>
          <span className="nb-poll-notice__text">
            <strong>Live poll</strong>
            <span>{livePoll.question}</span>
          </span>
          <button
            type="button"
            className="nb-btn nb-btn--blue nb-btn--sm"
            onClick={() => {
              setView('poll');
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
          >
            Vote <ArrowRight size={14} />
          </button>
          <button type="button" className="nb-poll-notice__close" onClick={() => setPollNoticeDismissed(true)} aria-label="Dismiss poll alert">
            <X size={16} strokeWidth={3} />
          </button>
        </div>
      )}

      {/* Floating Create Post button with periodic shine */}
      <button type="button" className="nb-fab" onClick={openComposer}>
        <Plus size={20} strokeWidth={3} /> {isMember ? 'Create Post' : 'New Post'}
        {isMember && <span className="nb-fab__quota">{postsLeft}/{access.limits.posts}</span>}
      </button>

      {composerOpen && (
        <CreatePostModal onClose={() => setComposerOpen(false)} onPublish={publish} onSaveDraft={saveDraft} postsLeft={postsLeft} postLimit={access.limits.posts} repliesLeft={repliesLeft} />
      )}

      {loginGate && (
        <div className="nb-modal" role="dialog" aria-modal="true" aria-labelledby="nb-gate-title" onClick={() => setLoginGate(null)}>
          <div className="nb-modal__card nb-gate" onClick={(e) => e.stopPropagation()}>
            <header className="nb-modal__head">
              <h3 id="nb-gate-title">{signedIn ? 'POST FROM YOUR DASHBOARD' : 'JOIN AS A MEMBER'}</h3>
              <button type="button" onClick={() => setLoginGate(null)} aria-label="Close">
                <X size={20} strokeWidth={3} />
              </button>
            </header>
            <div className="nb-modal__body">
              <p className="nb-gate__lead">
                {signedIn ? `You're signed in — ${loginGate} from Jaago Voices in your member dashboard.` : `Join JAAGO as a member to ${loginGate}.`}
              </p>
              <p className="nb-hint">
                Anyone can read Jaago Voices. Trusted SOA JAAGO club members can post 3 times and reply 20 times a day from their
                member dashboard — after 2 offline JAAGO activities and a vouch from a trusted member.
              </p>
            </div>
            <footer className="nb-modal__foot">
              <button type="button" className="nb-btn nb-btn--ghost" onClick={() => setLoginGate(null)}>
                Keep reading
              </button>
              <button
                type="button"
                className="nb-btn nb-btn--blue"
                onClick={() => navigate(signedIn ? '/dashboard?tab=community' : '/login')}
              >
                <LogIn size={16} /> {signedIn ? 'Open my dashboard' : 'Join / sign in as member'}
              </button>
            </footer>
          </div>
        </div>
      )}

      {disclaimerOpen && access.level !== 'visitor' && access.level !== 'not-soa' && (
        <VoicesDisclaimer
          onClose={() => setDisclaimerOpen(false)}
          onAccept={() => {
            acceptDisclaimer();
            setDisclaimerOpen(false);
            setToast('Thanks — you can read and report now. Finish the steps to unlock posting.');
          }}
        />
      )}

      {reporting && <ReportDialog target={reporting} onSubmit={sendReport} onClose={() => setReporting(null)} />}

      {toast && (
        <div className="nb-toast" role="status">
          {toast}
        </div>
      )}
    </div>
  );
}
