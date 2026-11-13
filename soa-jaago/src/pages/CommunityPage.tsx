import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { isSignedIn } from '../member/memberAuth';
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
  Check,
  UsersRound,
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
import {
  DISCUSSIONS,
  SPACES,
  POLLS,
  OFFICIAL_UPDATES,
  PEOPLE,
  COMMUNITY_GUIDELINES,
  VOICE_GROUPS,
  THEME_COLORS,
  trendingScore,
  type Discussion,
  type ThemeKey,
} from '../data/communityData';
import { THEME_ICONS } from '../components/community/voiceIcons';
import './CommunityPage.css';

type View = 'home' | 'groups' | 'spaces' | 'people' | 'saved' | 'drafts' | 'idea' | 'guidelines' | 'poll';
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

const VOTES_KEY = 'jaago_poll_votes';
const POST_QUOTA_KEY = 'jaago_voices_post_quota';
const DAILY_POST_LIMIT = 3;
const GROUPS_KEY = 'jaago_voices_groups';

const today = () => new Date().toISOString().slice(0, 10);

/** Posts published today (members get 3 per day; replies are unlimited). */
function readPostsToday(): number {
  try {
    const q = JSON.parse(localStorage.getItem(POST_QUOTA_KEY) || '{}');
    return q.date === today() ? Number(q.count) || 0 : 0;
  } catch {
    return 0;
  }
}

function readJoinedGroups(): string[] {
  try {
    return JSON.parse(localStorage.getItem(GROUPS_KEY) || '[]');
  } catch {
    return [];
  }
}

function readPollVotes(): Record<string, string> {
  try {
    return JSON.parse(localStorage.getItem(VOTES_KEY) || '{}');
  } catch {
    return {};
  }
}

/**
 * Jaago Voices. On /community anyone can read; posting and replying need a member sign-in.
 * `embedded` renders the same page inside the member dashboard (no site navbar, member is signed in).
 */
export default function CommunityPage({ embedded = false }: { embedded?: boolean }) {
  const navigate = useNavigate();
  const isMember = embedded || isSignedIn();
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
  const [postsToday, setPostsToday] = useState(readPostsToday);
  const [loginGate, setLoginGate] = useState<string | null>(null);
  const [joinedGroups, setJoinedGroups] = useState<string[]>(readJoinedGroups);
  const postsLeft = Math.max(0, DAILY_POST_LIMIT - postsToday);

  const requireLogin = (reason: string) => setLoginGate(reason);

  const openComposer = () => {
    if (!isMember) return requireLogin('create a post');
    if (postsLeft <= 0) {
      setToast(`You've shared ${DAILY_POST_LIMIT} posts today — come back tomorrow. Replies are unlimited.`);
      return;
    }
    setComposerOpen(true);
  };

  const toggleGroup = (id: string) => {
    if (!isMember) return requireLogin('join a group');
    setJoinedGroups((g) => {
      const next = g.includes(id) ? g.filter((x) => x !== id) : [...g, id];
      try {
        localStorage.setItem(GROUPS_KEY, JSON.stringify(next));
      } catch {
        /* ignore */
      }
      return next;
    });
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

  // X-style focus: once you scroll into the feed, the masthead (logo + search) and the
  // site navbar slide away so updates, spaces and posts get the whole screen.
  useEffect(() => {
    if (embedded) return;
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
    document.body.classList.toggle('nb-chrome-hidden', mastHidden);
  }, [mastHidden]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(''), 2600);
    return () => clearTimeout(t);
  }, [toast]);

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
      setToast(`Daily limit reached — ${DAILY_POST_LIMIT} posts per day. Replies are unlimited.`);
      return;
    }
    const nextCount = postsToday + 1;
    setPostsToday(nextCount);
    try {
      localStorage.setItem(POST_QUOTA_KEY, JSON.stringify({ date: today(), count: nextCount }));
    } catch {
      /* ignore */
    }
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
    { key: 'groups', label: 'Groups', icon: UsersRound, count: joinedGroups.length || undefined },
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
        {list.map((p) => (
          <PostRow
            key={p.id}
            post={p}
            vote={votes[p.id] ?? 0}
            saved={saved.has(p.id)}
            expanded={expanded === p.id}
            onVote={(d) => castVote(p.id, d)}
            onSave={() => toggleSave(p.id)}
            onToggle={() => setExpanded((e) => (e === p.id ? null : p.id))}
            onReport={() => setToast('🚩 Reported. 3 reports auto-hide a post for admin review.')}
            canReply={isMember}
            onRequireLogin={() => requireLogin('reply to discussions')}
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
            <img src="/images/header.png" alt="" />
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
          {view === 'home' && (
            <>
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
              <section className="nb-block">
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

          {view === 'groups' && (
            <section className="nb-block">
              <h2 className="nb-block__head nb-block__head--purple">
                <UsersRound size={20} strokeWidth={2.6} /> GROUPS
              </h2>
              <div className="nb-block__body nb-groups">
                {VOICE_GROUPS.map((g, i) => {
                  const on = joinedGroups.includes(g.id);
                  const count = posts.filter((p) => p.theme === g.theme).length;
                  const ThemeIcon = THEME_ICONS[g.theme];
                  const theme = THEME_COLORS[g.theme];
                  const openGroup = () => {
                    setTheme(g.theme);
                    setView('home');
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  };
                  return (
                    <article
                      key={g.id}
                      className={`nb-gcard${on ? ' is-on' : ''}`}
                      style={{ '--g-tint': theme.bg, '--g-ink': theme.ink, '--g': g.color } as React.CSSProperties}
                    >
                      <header className="nb-gcard__cover" data-rank={`#${i + 1}`}>
                        <img src={g.cover} alt="" loading="lazy" />
                        <span className="nb-gcard__stripes" aria-hidden="true" />
                        <div className="nb-gcard__badges">
                          <span className="nb-gcard__badge is-kind">
                            <UsersRound size={13} strokeWidth={2.6} /> Group
                          </span>
                          <span className="nb-gcard__badge" style={{ color: theme.ink }}>
                            <ThemeIcon size={13} strokeWidth={2.6} /> {g.theme}
                          </span>
                        </div>
                        <img className="nb-gcard__avatar" src={g.avatar} alt="" loading="lazy" />
                      </header>

                      <div className="nb-gcard__body">
                        <h3>{g.name}</h3>
                        <p className="nb-gcard__blurb">{g.blurb}</p>
                        <span className="nb-gcard__lead">
                          Led by <strong>{g.lead}</strong>
                        </span>
                      </div>

                      <div className="nb-gcard__stats">
                        <div>
                          <span className="nb-gcard__val">
                            <Users size={17} strokeWidth={2.6} /> {g.members + (on ? 1 : 0)}
                          </span>
                          <span className="nb-gcard__lbl">Members</span>
                        </div>
                        <button type="button" onClick={openGroup}>
                          <span className="nb-gcard__val">
                            <MessageSquare size={17} strokeWidth={2.6} /> {count}
                          </span>
                          <span className="nb-gcard__lbl">Discussions</span>
                        </button>
                        <button type="button" className={on ? 'is-active' : ''} onClick={() => toggleGroup(g.id)} aria-pressed={on}>
                          <span className="nb-gcard__val">{on ? <Check size={17} strokeWidth={3} /> : <Plus size={17} strokeWidth={3} />}</span>
                          <span className="nb-gcard__lbl">{on ? 'Joined' : 'Join'}</span>
                        </button>
                      </div>

                      <button type="button" className="nb-gcard__cta" onClick={openGroup}>
                        OPEN GROUP DISCUSSIONS →
                      </button>
                    </article>
                  );
                })}
              </div>
            </section>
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
                    <em>{p.score} pts</em>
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
        <Plus size={20} strokeWidth={3} /> Create Post
        {isMember && <span className="nb-fab__quota">{postsLeft}/{DAILY_POST_LIMIT}</span>}
      </button>

      {composerOpen && (
        <CreatePostModal onClose={() => setComposerOpen(false)} onPublish={publish} onSaveDraft={saveDraft} postsLeft={postsLeft} />
      )}

      {loginGate && (
        <div className="nb-modal" role="dialog" aria-modal="true" aria-labelledby="nb-gate-title" onClick={() => setLoginGate(null)}>
          <div className="nb-modal__card nb-gate" onClick={(e) => e.stopPropagation()}>
            <header className="nb-modal__head">
              <h3 id="nb-gate-title">MEMBERS ONLY</h3>
              <button type="button" onClick={() => setLoginGate(null)} aria-label="Close">
                <X size={20} strokeWidth={3} />
              </button>
            </header>
            <div className="nb-modal__body">
              <p className="nb-gate__lead">Sign in as a JAAGO member to {loginGate}.</p>
              <p className="nb-hint">
                Anyone can read Jaago Voices. Members can post up to {DAILY_POST_LIMIT} times a day and reply as often as they
                like — straight from their member dashboard.
              </p>
            </div>
            <footer className="nb-modal__foot">
              <button type="button" className="nb-btn nb-btn--ghost" onClick={() => setLoginGate(null)}>
                Keep reading
              </button>
              <button type="button" className="nb-btn nb-btn--blue" onClick={() => navigate('/login')}>
                <LogIn size={16} /> Sign in as member
              </button>
            </footer>
          </div>
        </div>
      )}

      {toast && (
        <div className="nb-toast" role="status">
          {toast}
        </div>
      )}
    </div>
  );
}
