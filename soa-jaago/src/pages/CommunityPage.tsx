'use client';
import { useEffect, useRef, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useSession, type MemberProfile } from '../member/memberAuth';
import { VISITOR_ACCESS, type CommunityAccess } from '../member/communityAccess';
import { errorMessage } from '../lib/api';
import {
  voices,
  VoicesActionsContext,
  type SortKey,
} from '../member/voices';
import { VoicesDisclaimer, VoicesAccessPanel, ReportDialog, VoicesPortal, type ReportTarget } from '../components/community/VoicesGate';
import {
  House,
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
  PollCard,
  PostRow,
  CreatePostModal,
  type FilterOption,
  type NewPostInput,
} from '../components/community/VoicesWidgets';
import { LivePulse, NewPostsPill } from '../components/community/LiveFeed';
import {
  COMMUNITY_GUIDELINES,
  THEME_COLORS,
  type Discussion,
  type OfficialUpdate,
  type Person,
  type Poll,
  type Reply,
  type ThemeKey,
} from '../data/communityData';
import './CommunityPage.css';

type View = 'home' | 'people' | 'saved' | 'drafts' | 'idea' | 'guidelines' | 'poll';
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

/**
 * Jaago Voices. On /community anyone can read. Inside the member dashboard (`embedded`), trusted
 * SOA JAAGO club members can post (3/day) and reply (20/day); see member/communityAccess.ts.
 */
export default function CommunityPage({
  embedded = false,
  profile: profileProp,
  onOpenProfile,
}: {
  embedded?: boolean;
  profile?: MemberProfile | null;
  /** accepted for the dashboard's call; the server counts offline activities itself */
  offlineActivities?: number;
  onOpenProfile?: () => void;
}) {
  const navigate = useNavigate();
  const session = useSession();
  const signedIn = session.status === 'in';
  const profile = profileProp ?? (signedIn ? session.profile : null);
  const [serverAccess, setServerAccess] = useState<CommunityAccess>(VISITOR_ACCESS);
  // The public page (/community, linked from the landing page) is read-only for everyone: signed-in
  // members can vote, save and report there, but posting and replying happen in the dashboard.
  const access: CommunityAccess = embedded ? serverAccess : { ...serverAccess, canPost: false, canReply: false };
  const isMember = access.canPost;
  const [disclaimerOpen, setDisclaimerOpen] = useState(false);
  const [reporting, setReporting] = useState<ReportTarget | null>(null);
  const [params] = useSearchParams();
  const deepLinkPost = params.get('post');

  const [view, setView] = useState<View>('home');
  const [sort, setSort] = useState<SortKey>('trending');
  const [theme, setTheme] = useState<ThemeFilter>('all');
  const [query, setQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [posts, setPosts] = useState<Discussion[]>([]);
  const [feedState, setFeedState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [votes, setVotes] = useState<Record<string, -1 | 0 | 1>>({});
  const [saved, setSaved] = useState<Set<string>>(() => new Set());
  const [savedPosts, setSavedPosts] = useState<Discussion[]>([]);
  const [likedReplies, setLikedReplies] = useState<Set<string>>(() => new Set());
  const [reported, setReported] = useState<Set<string>>(() => new Set());
  const [expanded, setExpanded] = useState<string | null>(deepLinkPost);
  const [updatesOpen, setUpdatesOpen] = useState(false);
  const [updates, setUpdates] = useState<OfficialUpdate[]>([]);
  const [polls, setPolls] = useState<Poll[]>([]);
  const [pollVotes, setPollVotes] = useState<Record<string, string>>({});
  const [people, setPeople] = useState<Person[] | null>(null);
  const [ideaOfWeek, setIdeaOfWeek] = useState<Discussion | null>(null);
  const [composerOpen, setComposerOpen] = useState(false);
  const [drafts, setDrafts] = useState<(NewPostInput & { id: number })[]>([]);
  const [toast, setToast] = useState('');
  const [pollNoticeDismissed, setPollNoticeDismissed] = useState(false);
  const [mastHidden, setMastHidden] = useState(false);
  const [loginGate, setLoginGate] = useState<string | null>(null);
  const postsLeft = access.postsLeft;
  const repliesLeft = access.repliesLeft;
  // Live feed: posts that arrived while you were reading queue up behind the "N new posts" pill
  const [pending, setPending] = useState<Discussion[]>([]);
  const [fresh, setFresh] = useState<string[]>([]);
  const feedRef = useRef<HTMLElement>(null);

  const loadAccess = async () => {
    try {
      setServerAccess(await voices.access());
    } catch {
      setServerAccess(VISITOR_ACCESS);
    }
  };
  const loadMyState = async () => {
    try {
      const st = await voices.myState();
      setVotes(Object.fromEntries(Object.entries(st.votes).map(([k, v]) => [k, v as -1 | 1])));
      setSaved(new Set(st.saved.map(String)));
      setLikedReplies(new Set(st.likes.map(String)));
      setReported(new Set(st.reported));
      voices.drafts().then((d) => setDrafts(d.map((x) => ({ id: x.id, kind: x.kind as NewPostInput['kind'], theme: x.theme as ThemeKey, title: x.title, excerpt: x.excerpt })))).catch(() => undefined);
      voices.myPollVotes().then((r) => setPollVotes(Object.fromEntries(Object.entries(r.votes).map(([k, v]) => [k, String(v)])))).catch(() => undefined);
    } catch {
      /* signed-in extras are optional: the feed still reads */
    }
  };

  // who am I here? (access level, today's limits, my votes / saves / reports)
  useEffect(() => {
    if (!signedIn) {
      setServerAccess(VISITOR_ACCESS);
      return;
    }
    void loadAccess();
    void loadMyState();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signedIn]);

  // the disclaimer greets a signed-in SOA member in the dashboard until they have agreed
  useEffect(() => {
    if (embedded && signedIn && serverAccess.level === 'needs-disclaimer') setDisclaimerOpen(true);
  }, [embedded, signedIn, serverAccess.level]);

  useEffect(() => {
    const t = window.setTimeout(() => setDebouncedQuery(query.trim()), 300);
    return () => window.clearTimeout(t);
  }, [query]);

  const loadFeed = async () => {
    try {
      const r = await voices.feed({ sort, theme, q: debouncedQuery });
      setPosts(r.posts);
      setFeedState('ready');
    } catch {
      setFeedState('error');
    }
  };
  useEffect(() => {
    setFeedState('loading');
    void loadFeed();
    setPending([]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sort, theme, debouncedQuery]);

  // polls, official updates, Idea of the Week: public
  useEffect(() => {
    voices.polls().then(setPolls).catch(() => undefined);
    voices.updates().then(setUpdates).catch(() => undefined);
    voices.highlights().then((h) => setIdeaOfWeek(h.ideaOfWeek)).catch(() => undefined);
  }, []);

  // the People Directory and Saved list are for signed-in members
  useEffect(() => {
    if (view === 'people' && signedIn) voices.people().then(setPeople).catch(() => setPeople([]));
    if (view === 'saved' && signedIn) voices.saved().then(setSavedPosts).catch(() => setSavedPosts([]));
  }, [view, signedIn]);

  /** Visitors and members who aren't trusted yet see why they can't post. */
  const requireLogin = (reason: string) => {
    if (signedIn && embedded) {
      if (access.level === 'needs-disclaimer') return setDisclaimerOpen(true);
      setToast(access.reason || `To ${reason}, finish the steps in “Unlock posting” at the top of Voices.`);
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

  /** Runs before every reply: the server enforces trust and the daily limit; this only gives a friendlier message. */
  const beforeReply = () => {
    if (!access.canReply) {
      requireLogin('reply');
      return false;
    }
    if (repliesLeft <= 0) {
      setToast(`Daily limit reached — ${access.limits.replies} replies per day. It resets at midnight.`);
      return false;
    }
    return true;
  };

  const openReport = (t: ReportTarget) => {
    if (!signedIn) return setLoginGate('report content');
    if (!access.canReport) return requireLogin('report content');
    if (reported.has(`${t.type}:${t.targetId}`)) return setToast('You already reported this — admins have it in their queue.');
    setReporting(t);
  };

  const sendReport = async (reason: string) => {
    if (!reporting) return;
    const t = reporting;
    setReporting(null);
    try {
      await voices.report(t.type, t.targetId, reason);
      setReported((r) => new Set(r).add(`${t.type}:${t.targetId}`));
      setToast('🚩 Reported. It’s in the admin review queue — the most-reported items are reviewed first.');
    } catch (e) {
      setToast(errorMessage(e, 'Could not send the report.'));
    }
  };

  const unvotedLivePoll = polls.some((p) => p.status === 'LIVE' && !pollVotes[p.id]);

  // Deep link from the landing Spotlight: scroll to & expand the thread
  useEffect(() => {
    if (!deepLinkPost) return;
    // the query string can arrive after the first render (statically rendered page), so open the post here too
    setExpanded(deepLinkPost);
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

  // "N new posts": ask the server every 20 s what arrived after the newest post on screen
  useEffect(() => {
    if (view !== 'home' || sort !== 'latest') return;
    const id = window.setInterval(async () => {
      if (document.hidden || !posts.length) return;
      const newest = Math.max(...posts.map((p) => Number(p.id)));
      try {
        const r = await voices.newPosts(String(newest), theme);
        setPending(r.posts);
      } catch {
        /* try again next time */
      }
    }, 20000);
    return () => window.clearInterval(id);
  }, [view, sort, theme, posts]);

  const showPending = () => {
    setPosts((list) => [...pending, ...list.filter((p) => !pending.some((n) => n.id === p.id))]);
    setFresh(pending.map((p) => p.id));
    setPending([]);
    feedRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    window.setTimeout(() => setFresh([]), 4500);
  };

  // PostRow adds my own vote on top of the post's score, so hand it the score without it
  const shown = (p: Discussion): Discussion => ({ ...p, upvotes: p.upvotes - (votes[p.id] ?? 0) });
  const visiblePosts = posts;

  const castVote = async (id: string, dir: -1 | 1) => {
    if (!signedIn) return setLoginGate('vote on discussions');
    const before = votes[id] ?? 0;
    const next: -1 | 0 | 1 = before === dir ? 0 : dir;
    setVotes((v) => ({ ...v, [id]: next }));
    try {
      const r = await voices.vote(id, next);
      setPosts((list) => list.map((p) => (p.id === id ? { ...p, upvotes: r.upvotes } : p)));
    } catch (e) {
      setVotes((v) => ({ ...v, [id]: before }));
      setToast(errorMessage(e, 'Could not record your vote.'));
    }
  };

  const toggleSave = async (id: string) => {
    if (!signedIn) return setLoginGate('save posts');
    const on = !saved.has(id);
    setSaved((s) => {
      const n = new Set(s);
      if (on) n.add(id);
      else n.delete(id);
      return n;
    });
    try {
      await voices.save(id, on);
      if (view === 'saved') voices.saved().then(setSavedPosts).catch(() => undefined);
    } catch (e) {
      setSaved((s) => {
        const n = new Set(s);
        if (on) n.delete(id);
        else n.add(id);
        return n;
      });
      setToast(errorMessage(e, 'Could not save the post.'));
    }
  };

  const votePoll = async (pollId: string, optionId: string) => {
    if (!signedIn) return setLoginGate('vote in polls');
    try {
      const r = await voices.votePoll(pollId, optionId);
      setPolls((list) => list.map((p) => (p.id === pollId ? r.poll : p)));
      setPollVotes((prev) => ({ ...prev, [pollId]: r.myVote }));
      setToast('🗳 Vote counted! The poll alert is cleared.');
    } catch (e) {
      setToast(errorMessage(e, 'Could not record your vote.'));
    }
  };

  const publish = async (p: NewPostInput, draftId?: number) => {
    if (!isMember) return requireLogin('publish a post');
    if (postsLeft <= 0) {
      setToast(`Daily limit reached — ${access.limits.posts} posts per day. It resets at midnight.`);
      return;
    }
    try {
      const r = await voices.createPost({ ...p, draftId });
      setServerAccess(r.access);
      setPosts((list) => [r.post, ...list]);
      if (draftId) setDrafts((d) => d.filter((x) => x.id !== draftId));
      setComposerOpen(false);
      setView('home');
      setExpanded(r.post.id);
      setToast('🚀 Posted! It is live.');
    } catch (e) {
      setToast(errorMessage(e, 'Could not publish your post.'));
    }
  };

  const saveDraft = async (p: NewPostInput) => {
    try {
      const d = await voices.saveDraft(p);
      setDrafts((all) => [{ ...p, id: d.id }, ...all]);
      setComposerOpen(false);
      setToast('📝 Saved to My Drafts');
    } catch (e) {
      setToast(errorMessage(e, 'Could not save the draft.'));
    }
  };

  const actions = {
    likedReplies,
    postReply: async (postId: string, text: string, parentId?: string): Promise<Reply | null> => {
      try {
        const r = await voices.reply(postId, text, parentId);
        setServerAccess(r.access);
        setPosts((list) => list.map((p) => (p.id === postId ? { ...p, replies: p.replies + 1 } : p)));
        return r.reply;
      } catch (e) {
        setToast(errorMessage(e, 'Could not post your reply.'));
        return null;
      }
    },
    likeReply: async (replyId: string, liked: boolean): Promise<number | null> => {
      try {
        const r = await voices.like(replyId, liked);
        setLikedReplies((s) => {
          const n = new Set(s);
          if (liked) n.add(replyId);
          else n.delete(replyId);
          return n;
        });
        return r.likes;
      } catch (e) {
        setToast(errorMessage(e, 'Could not like the reply.'));
        return null;
      }
    },
  };

  const acceptDisclaimerNow = async () => {
    try {
      const d = await voices.disclaimer();
      await voices.acceptDisclaimer(d.currentVersion);
      setDisclaimerOpen(false);
      await loadAccess();
      setToast('Thanks — you can read and report now. Finish the steps to unlock posting.');
    } catch (e) {
      setToast(errorMessage(e, 'Could not save your answer.'));
    }
  };

  const livePoll = polls.find((p) => p.status === 'LIVE');

  const NAV: { key: View; label: string; icon: LucideIcon; count?: number; alert?: boolean }[] = [
    { key: 'home', label: 'Home', icon: House },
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
            post={shown(p)}
            vote={votes[p.id] ?? 0}
            saved={saved.has(p.id)}
            expanded={expanded === p.id}
            onVote={(d) => void castVote(p.id, d)}
            onSave={() => void toggleSave(p.id)}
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
    <VoicesActionsContext.Provider value={actions}>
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
              onOpenDisclaimer={() => setDisclaimerOpen(true)}
              onOpenProfile={onOpenProfile}
            />
          )}
          {view === 'home' && (
            <>
              <LivePulse />

              {/* Official updates */}
              <section className={`nb-updates${updatesOpen ? ' is-open' : ''}`}>
                <button type="button" className="nb-updates__bar" onClick={() => setUpdatesOpen((o) => !o)} aria-expanded={updatesOpen}>
                  <Megaphone size={20} strokeWidth={2.4} />
                  <strong>Official Updates ({updates.length})</strong>
                  <span className="nb-updates__toggle">
                    {updatesOpen ? 'Tap to collapse' : 'Tap to expand'} <ChevronDown size={16} />
                  </span>
                </button>
                {updatesOpen && (
                  <ul className="nb-updates__list">
                    {updates.map((u) => (
                      <li key={u.id}>
                        <strong>{u.title}</strong>
                        <span>{u.body}</span>
                        <em>{u.date}</em>
                      </li>
                    ))}
                  </ul>
                )}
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
                  {feedState === 'loading' && <p className="nb-empty">Loading discussions…</p>}
                  {feedState === 'error' && (
                    <p className="nb-empty">
                      Could not load discussions.{' '}
                      <button type="button" className="nb-btn nb-btn--ghost nb-btn--sm" onClick={() => void loadFeed()}>
                        Try again
                      </button>
                    </p>
                  )}
                  {feedState === 'ready' && renderPosts(visiblePosts, 'No posts match — try another theme or search.')}
                </div>
              </section>
            </>
          )}

          {view === 'poll' && (
            <section className="nb-block nb-block--plain">
              <h2 className="nb-page-title">📊 Community Polls</h2>
              <div className="nb-poll-grid">
                {polls.length === 0 && <p className="nb-empty">No polls yet.</p>}
                {polls.map((p) => (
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
                {signedIn
                  ? renderPosts(
                      savedPosts.filter((p) => saved.has(p.id)),
                      'Nothing saved yet — tap “Save” on any discussion to keep it here.'
                    )
                  : <p className="nb-empty">Sign in to save discussions.</p>}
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
                  <div key={d.id} className="nb-draft">
                    <div>
                      <span className="nb-chip">{d.kind}</span> <span className="nb-chip">{d.theme}</span>
                      <strong>{d.title}</strong>
                    </div>
                    <div className="nb-draft__actions">
                      <button
                        type="button"
                        className="nb-btn nb-btn--blue nb-btn--sm"
                        onClick={() => void publish(d, d.id)}
                      >
                        Publish
                      </button>
                      <button
                        type="button"
                        className="nb-btn nb-btn--ghost nb-btn--sm"
                        onClick={() => {
                          void voices.deleteDraft(d.id).catch(() => undefined);
                          setDrafts((all) => all.filter((_, j) => j !== i));
                        }}
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {view === 'idea' && !ideaOfWeek && <p className="nb-empty">No idea of the week yet — pitch one!</p>}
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
                {!signedIn && <p className="nb-empty">Sign in to see the people directory.</p>}
                {signedIn && people === null && <p className="nb-empty">Loading…</p>}
                {(people ?? []).map((p) => (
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
        <VoicesPortal>
          <CreatePostModal onClose={() => setComposerOpen(false)} onPublish={(p) => void publish(p)} onSaveDraft={(p) => void saveDraft(p)} postsLeft={postsLeft} postLimit={access.limits.posts} repliesLeft={repliesLeft} />
        </VoicesPortal>
      )}

      {loginGate && (
        <VoicesPortal>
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
        </VoicesPortal>
      )}

      {disclaimerOpen && access.level !== 'visitor' && access.level !== 'not-soa' && (
        <VoicesDisclaimer
          onClose={() => setDisclaimerOpen(false)}
          onAccept={() => void acceptDisclaimerNow()}
        />
      )}

      {reporting && <ReportDialog target={reporting} onSubmit={(r) => void sendReport(r)} onClose={() => setReporting(null)} />}

      {toast && (
        <div className="nb-toast" role="status">
          {toast}
        </div>
      )}
    </div>
    </VoicesActionsContext.Provider>
  );
}
