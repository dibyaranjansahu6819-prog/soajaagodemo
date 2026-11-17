import { useEffect, useRef, useState } from 'react';
import {
  Mic,
  Hand,
  ArrowRight,
  ChartBar,
  Clock,
  Users,
  ChevronDown,
  Check,
  MessageSquare,
  Bookmark,
  Share2,
  Flag,
  X,
  Heart,
  CornerDownRight,
  Send,
} from 'lucide-react';
import {
  THEME_COLORS,
  KIND_STYLES,
  timeAgo,
  buildThread,
  countReplies,
  type Reply,
  type Discussion,
  type Poll,
  type Space,
  type DiscussionKind,
  type ThemeKey,
} from '../../data/communityData';

/* ─────────────────────────── Dropdown filter ─────────────────────────── */

export interface FilterOption<T extends string> {
  value: T;
  label: string;
  emoji?: string;
}

export function FilterMenu<T extends string>({
  name,
  value,
  options,
  onChange,
}: {
  name: string;
  value: T;
  options: FilterOption<T>[];
  onChange: (v: T) => void;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const current = options.find((o) => o.value === value) ?? options[0];

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDoc);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDoc);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  return (
    <div className="nb-filter" ref={ref}>
      <button
        type="button"
        className={`nb-filter__btn${open ? ' is-open' : ''}`}
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="listbox"
        aria-expanded={open}
      >
        <span className="nb-filter__name">{name}:</span>
        <span>
          {current.emoji} {current.label}
        </span>
        <ChevronDown size={16} strokeWidth={3} />
      </button>
      {open && (
        <ul className="nb-filter__menu" role="listbox" aria-label={name}>
          {options.map((o) => (
            <li key={o.value}>
              <button
                type="button"
                role="option"
                aria-selected={o.value === value}
                className={o.value === value ? 'is-selected' : ''}
                onClick={() => {
                  onChange(o.value);
                  setOpen(false);
                }}
              >
                <span>
                  {o.emoji} {o.label}
                </span>
                {o.value === value && <Check size={14} strokeWidth={3} />}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/* ─────────────────────────── Live Space card ─────────────────────────── */

const REACTIONS = ['👏', '❤️', '👍', '🔥'];

export function SpaceCard({ space, compact = false }: { space: Space; compact?: boolean }) {
  const [joined, setJoined] = useState(false);
  const [hand, setHand] = useState(false);
  const [listeners, setListeners] = useState(space.listeners);
  const [bursts, setBursts] = useState<{ id: number; emoji: string; x: number }[]>([]);
  const burstId = useRef(0);
  const isLive = space.status === 'LIVE';
  const isEnded = space.status === 'ENDED';

  // Live listener count drifts a little, like a real room
  useEffect(() => {
    if (!isLive) return;
    const t = setInterval(() => {
      setListeners((n) => Math.max(1, n + Math.round(Math.random() * 4 - 1.6)));
    }, 2600);
    return () => clearInterval(t);
  }, [isLive]);

  const react = (emoji: string) => {
    const id = ++burstId.current;
    setBursts((b) => [...b, { id, emoji, x: 10 + Math.random() * 80 }]);
    setTimeout(() => setBursts((b) => b.filter((x) => x.id !== id)), 1400);
  };

  const toggleJoin = () => {
    setJoined((j) => !j);
    setListeners((n) => n + (joined ? -1 : 1));
    if (joined) setHand(false);
  };

  return (
    <article className={`nb-space is-${space.status.toLowerCase()}${compact ? ' is-compact' : ''}`}>
      <div className="nb-space__art" aria-hidden="true">
        <img src="/images/community/spaces-mic.webp" alt="" draggable={false} />
        {isLive && <span className="nb-space__wave" />}
      </div>

      <div className="nb-space__body">
        <div className="nb-space__top">
          {isLive && (
            <span className="nb-live-badge">
              <span className="nb-live-dot" /> LIVE
            </span>
          )}
          {space.status === 'SCHEDULED' && <span className="nb-sched-badge">⏰ SCHEDULED</span>}
          {isEnded && <span className="nb-ended-badge">ENDED</span>}
          <span className="nb-space__when">{space.when}</span>
        </div>

        <h3 className="nb-space__title">“{space.title}”</h3>

        <p className="nb-space__meta">
          <Mic size={14} /> <strong>Speakers:</strong> {space.speakers.join(' · ')}
        </p>
        {!isEnded && space.status !== 'SCHEDULED' && (
          <p className="nb-space__meta">
            <Users size={14} /> <strong>{listeners}</strong> listening
          </p>
        )}

        {isLive && (
          <div className="nb-space__actions">
            <div className="nb-space__reactions">
              {REACTIONS.map((e) => (
                <button key={e} type="button" className="nb-react" onClick={() => react(e)} aria-label={`React ${e}`}>
                  {e}
                </button>
              ))}
            </div>
            <button
              type="button"
              className={`nb-btn nb-btn--ghost${hand ? ' is-on' : ''}`}
              onClick={() => setHand((h) => !h)}
              disabled={!joined}
              title={joined ? undefined : 'Join the space to raise your hand'}
            >
              <Hand size={16} /> {hand ? 'Hand raised' : 'Raise Hand'}
            </button>
            <button type="button" className={`nb-btn nb-btn--blue${joined ? ' is-on' : ''}`} onClick={toggleJoin}>
              {joined ? 'Leave Space' : 'Join Space'} {!joined && <ArrowRight size={16} />}
            </button>
          </div>
        )}
        {space.status === 'SCHEDULED' && (
          <div className="nb-space__actions">
            <button type="button" className={`nb-btn nb-btn--ghost${joined ? ' is-on' : ''}`} onClick={() => setJoined((j) => !j)}>
              {joined ? '✓ Reminder set' : '🔔 Remind me'}
            </button>
          </div>
        )}
        {isEnded && (
          <div className="nb-space__actions">
            <button type="button" className="nb-btn nb-btn--ghost">
              📝 Read summary
            </button>
          </div>
        )}
      </div>

      {/* Floating reactions */}
      {bursts.map((b) => (
        <span key={b.id} className="nb-burst" style={{ left: `${b.x}%` }} aria-hidden="true">
          {b.emoji}
        </span>
      ))}
    </article>
  );
}

/* ─────────────────────────── Poll card ─────────────────────────── */

export function PollCard({
  poll,
  votedOption,
  onVote,
}: {
  poll: Poll;
  votedOption?: string;
  onVote: (pollId: string, optionId: string) => void;
}) {
  const [picked, setPicked] = useState<string | undefined>(votedOption);
  const isLive = poll.status === 'LIVE';
  const hasVoted = Boolean(votedOption);

  const options = poll.options.map((o) => ({ ...o, votes: o.votes + (votedOption === o.id ? 1 : 0) }));
  const total = options.reduce((s, o) => s + o.votes, 0);
  const winner = options.reduce((a, b) => (b.votes > a.votes ? b : a), options[0]);

  return (
    <article className={`nb-poll is-${poll.status.toLowerCase()}`}>
      <header className="nb-poll__head">
        <ChartBar size={22} strokeWidth={2.6} />
        <h3>COMMUNITY POLL</h3>
        {isLive ? (
          <span className="nb-live-badge nb-live-badge--sm">
            <span className="nb-live-dot" /> LIVE
          </span>
        ) : (
          <span className="nb-ended-badge">ENDED</span>
        )}
      </header>

      <div className="nb-poll__body">
        <div className="nb-poll__meta">
          <span className="nb-chip nb-chip--purple">🛡 Set by {poll.setBy}</span>
          <span className="nb-poll__ends">
            <Clock size={14} /> {poll.endsIn}
          </span>
        </div>

        <h4 className="nb-poll__q">{poll.question}</h4>

        <div className="nb-poll__options" role="radiogroup" aria-label={poll.question}>
          {options.map((o) => {
            const pct = total ? Math.round((o.votes / total) * 100) : 0;
            const isPicked = picked === o.id;
            const isWinner = !isLive && o.id === winner.id;
            return (
              <button
                key={o.id}
                type="button"
                role="radio"
                aria-checked={isPicked}
                disabled={!isLive || hasVoted}
                className={`nb-poll__opt tone-${o.tone}${isPicked ? ' is-picked' : ''}${isWinner ? ' is-winner' : ''}`}
                onClick={() => setPicked(o.id)}
              >
                <span className="nb-poll__emoji" aria-hidden="true">
                  {o.emoji}
                </span>
                <span className="nb-poll__opt-main">
                  <span className="nb-poll__opt-label">
                    {o.label}
                    {isWinner && ' 👑'}
                    {votedOption === o.id && <em> · your vote</em>}
                  </span>
                  <span className="nb-poll__bar">
                    <span style={{ width: `${pct}%` }} />
                  </span>
                </span>
                <span className="nb-poll__pct">{pct}%</span>
              </button>
            );
          })}
        </div>

        <div className="nb-poll__foot">
          <span>
            <Users size={14} /> {total} votes
          </span>
          <span>
            <Clock size={14} /> {poll.endsIn}
          </span>
        </div>

        {isLive && (
          <button
            type="button"
            className="nb-btn nb-btn--blue nb-btn--block"
            disabled={hasVoted || !picked}
            onClick={() => picked && onVote(poll.id, picked)}
          >
            {hasVoted ? (
              <>
                <Check size={16} strokeWidth={3} /> Voted — thanks!
              </>
            ) : picked ? (
              <>
                Vote Now <ArrowRight size={16} />
              </>
            ) : (
              'Pick an option to vote'
            )}
          </button>
        )}
      </div>
    </article>
  );
}

/* ─────────────────────────── Discussion row ─────────────────────────── */

export function PostRow({
  post,
  vote,
  saved,
  expanded,
  onVote,
  onSave,
  onToggle,
  onReport,
  canReply = true,
  onRequireLogin,
  beforeReply,
  onReportReply,
  lockedLabel,
  index = 0,
  isNew = false,
}: {
  /** Position in the list — staggers the entry animation. */
  index?: number;
  /** Just arrived via the "new posts" pill — highlighted briefly. */
  isNew?: boolean;
  post: Discussion;
  vote: -1 | 0 | 1;
  saved: boolean;
  expanded: boolean;
  onVote: (dir: -1 | 1) => void;
  onSave: () => void;
  onToggle: () => void;
  onReport: () => void;
  /** Members can reply; visitors are asked to sign in. */
  canReply?: boolean;
  onRequireLogin?: () => void;
  /** checks and uses today's reply quota; return false to block the reply */
  beforeReply?: () => boolean;
  onReportReply?: (reply: Reply) => void;
  /** text on the locked reply prompt for members who can't reply yet */
  lockedLabel?: string;
}) {
  const kind = KIND_STYLES[post.kind];
  const theme = THEME_COLORS[post.theme];
  const [copied, setCopied] = useState(false);

  const share = async () => {
    const url = `${window.location.origin}/community?post=${post.id}`;
    try {
      if (navigator.share) await navigator.share({ title: post.title, url });
      else {
        await navigator.clipboard?.writeText(url);
        setCopied(true);
        setTimeout(() => setCopied(false), 1800);
      }
    } catch {
      /* cancelled */
    }
  };

  return (
    <article
      id={`post-${post.id}`}
      className={`nb-post${expanded ? ' is-expanded' : ''}${isNew ? ' is-new' : ''}`}
      style={{ ['--i' as string]: Math.min(index, 8) }}
    >
      <div className="nb-post__votes">
        <button
          type="button"
          className={vote === 1 ? 'is-up' : ''}
          onClick={() => onVote(1)}
          aria-label="Upvote"
          aria-pressed={vote === 1}
        >
          ▲
        </button>
        <strong key={post.upvotes + vote} className="nb-pop">
          {post.upvotes + vote}
        </strong>
        <button
          type="button"
          className={vote === -1 ? 'is-down' : ''}
          onClick={() => onVote(-1)}
          aria-label="Downvote"
          aria-pressed={vote === -1}
        >
          ▼
        </button>
      </div>

      <div className="nb-post__main">
        <div className="nb-post__flairs">
          <span className="nb-chip nb-chip--tint" style={{ ['--chip-bg' as string]: kind.bg }}>
            {kind.emoji} {post.kind}
          </span>
          <span className="nb-chip nb-chip--tint" style={{ ['--chip-bg' as string]: theme.bg, ['--chip-ink' as string]: theme.ink }}>
            {theme.emoji} {post.theme}
          </span>
          {post.resolved && <span className="nb-resolved">✓ RESOLVED</span>}
        </div>

        <div className="nb-post__author">
          <img src={post.avatar} alt="" loading="lazy" />
          <strong>{post.author}</strong>
          <span>· {post.org} · {post.badge}</span>
          <em>{timeAgo(post.hoursAgo)}</em>
        </div>

        <button type="button" className="nb-post__title" onClick={onToggle} aria-expanded={expanded}>
          “{post.title}”
        </button>

        {expanded && <p className="nb-post__body">{post.excerpt}</p>}

        <div className="nb-post__actions">
          <button type="button" onClick={onToggle} aria-expanded={expanded}>
            <MessageSquare size={15} /> {post.replies}
          </button>
          <button type="button" onClick={onSave} className={saved ? 'is-saved' : ''} aria-pressed={saved}>
            <Bookmark size={15} fill={saved ? 'currentColor' : 'none'} /> {saved ? 'Saved' : 'Save'}
          </button>
          <button type="button" onClick={share}>
            <Share2 size={15} /> {copied ? 'Copied!' : 'Share'}
          </button>
          <button type="button" onClick={onReport}>
            <Flag size={15} /> Report
          </button>
          <span className="nb-post__views">
            👁 <span key={post.views} className="nb-pop">{post.views.toLocaleString()}</span>
          </span>
        </div>
      </div>

      {expanded && <ThreadView post={post} canReply={canReply} onRequireLogin={onRequireLogin} beforeReply={beforeReply} onReportReply={onReportReply} lockedLabel={lockedLabel} />}
    </article>
  );
}

/* ─────────────────────────── Thread (X-style replies) ─────────────────────────── */

const ME = { author: 'You', avatar: '/images/jaago-logo.png', org: 'JAAGO Member' };

function addChild(list: Reply[], parentId: string | null, reply: Reply): Reply[] {
  if (parentId === null) return [...list, reply];
  return list.map((r) =>
    r.id === parentId ? { ...r, children: [...r.children, reply] } : { ...r, children: addChild(r.children, parentId, reply) }
  );
}

function Composer({
  placeholder,
  autoFocus,
  onSubmit,
  onCancel,
}: {
  placeholder: string;
  autoFocus?: boolean;
  onSubmit: (text: string) => void;
  onCancel?: () => void;
}) {
  const [text, setText] = useState('');
  const send = () => {
    const t = text.trim();
    if (t.length < 2) return;
    onSubmit(t);
    setText('');
  };
  return (
    <div className="nb-composer">
      <img src={ME.avatar} alt="" className="nb-composer__avatar" />
      <textarea
        rows={1}
        value={text}
        autoFocus={autoFocus}
        placeholder={placeholder}
        aria-label={placeholder}
        maxLength={400}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            send();
          }
          if (e.key === 'Escape') onCancel?.();
        }}
      />
      {onCancel && (
        <button type="button" className="nb-btn nb-btn--ghost nb-btn--sm" onClick={onCancel}>
          Cancel
        </button>
      )}
      <button type="button" className="nb-btn nb-btn--blue nb-btn--sm" disabled={text.trim().length < 2} onClick={send}>
        <Send size={14} /> Reply
      </button>
    </div>
  );
}

function ReplyNode({
  reply,
  depth,
  replyingTo,
  setReplyingTo,
  onReply,
  canReply,
  onRequireLogin,
  onReport,
}: {
  canReply: boolean;
  onRequireLogin?: () => void;
  onReport?: (reply: Reply) => void;
  reply: Reply;
  depth: number;
  replyingTo: string | null;
  setReplyingTo: (id: string | null) => void;
  onReply: (parentId: string, text: string) => void;
}) {
  const [liked, setLiked] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const hasKids = reply.children.length > 0;

  return (
    <li className={`nb-reply${hasKids && !collapsed ? ' has-kids' : ''}`} style={{ '--depth': depth } as React.CSSProperties}>
      <div className="nb-reply__rail">
        <img src={reply.avatar} alt="" loading="lazy" />
        {hasKids && !collapsed && <span className="nb-reply__line" aria-hidden="true" />}
      </div>
      <div className="nb-reply__main">
        <div className="nb-reply__head">
          <strong>{reply.author}</strong>
          <span>{reply.org}</span>
          <em>· {timeAgo(reply.hoursAgo)}</em>
        </div>
        <p className="nb-reply__text">{reply.text}</p>
        <div className="nb-reply__actions">
          <button
            type="button"
            onClick={() => (canReply ? setReplyingTo(replyingTo === reply.id ? null : reply.id) : onRequireLogin?.())}
            aria-expanded={replyingTo === reply.id}
          >
            <MessageSquare size={14} /> Reply
          </button>
          <button type="button" className={liked ? 'is-liked' : ''} onClick={() => setLiked((l) => !l)} aria-pressed={liked}>
            <Heart size={14} fill={liked ? 'currentColor' : 'none'} /> {reply.likes + (liked ? 1 : 0)}
          </button>
          {onReport && reply.author !== 'You' && (
            <button type="button" className="nb-reply__report" onClick={() => onReport(reply)} aria-label={`Report reply by ${reply.author}`}>
              <Flag size={13} /> Report
            </button>
          )}
          {hasKids && (
            <button type="button" onClick={() => setCollapsed((c) => !c)}>
              <CornerDownRight size={14} /> {collapsed ? `Show ${countReplies(reply.children)} replies` : 'Hide replies'}
            </button>
          )}
        </div>
        {replyingTo === reply.id && (
          <Composer
            autoFocus
            placeholder={`Reply to ${reply.author.split(' ')[0]}…`}
            onCancel={() => setReplyingTo(null)}
            onSubmit={(t) => {
              onReply(reply.id, t);
              setReplyingTo(null);
              setCollapsed(false);
            }}
          />
        )}
        {hasKids && !collapsed && (
          <ul className="nb-thread__list">
            {reply.children.map((c) => (
              <ReplyNode
                key={c.id}
                reply={c}
                depth={depth + 1}
                replyingTo={replyingTo}
                setReplyingTo={setReplyingTo}
                onReply={onReply}
                canReply={canReply}
                onRequireLogin={onRequireLogin}
                onReport={onReport}
              />
            ))}
          </ul>
        )}
      </div>
    </li>
  );
}

export function ThreadView({
  post,
  canReply = true,
  onRequireLogin,
  beforeReply,
  onReportReply,
  lockedLabel = 'Sign in as a JAAGO member to join this discussion',
}: {
  post: Discussion;
  canReply?: boolean;
  onRequireLogin?: () => void;
  beforeReply?: () => boolean;
  onReportReply?: (reply: Reply) => void;
  lockedLabel?: string;
}) {
  const [replies, setReplies] = useState<Reply[]>(() => buildThread(post));
  const [replyingTo, setReplyingTo] = useState<string | null>(null);
  const shown = countReplies(replies);
  const hidden = Math.max(0, post.replies - shown);

  const add = (parentId: string | null, text: string) => {
    if (beforeReply && !beforeReply()) return;
    setReplies((list) =>
      addChild(list, parentId, {
        id: `me-${Date.now()}`,
        ...ME,
        text,
        hoursAgo: 0,
        likes: 0,
        children: [],
      })
    );
  };

  return (
    <section className="nb-thread" aria-label={`Replies to ${post.title}`}>
      {canReply ? (
        <Composer placeholder="Post your reply…" onSubmit={(t) => add(null, t)} />
      ) : (
        <button type="button" className="nb-login-prompt" onClick={onRequireLogin}>
          <span>{lockedLabel}</span>
          <ArrowRight size={16} />
        </button>
      )}
      {replies.length === 0 ? (
        <p className="nb-thread__empty">No replies yet — start the discussion.</p>
      ) : (
        <ul className="nb-thread__list nb-thread__list--root">
          {replies.map((r) => (
            <ReplyNode
              key={r.id}
              reply={r}
              depth={0}
              replyingTo={replyingTo}
              setReplyingTo={setReplyingTo}
              onReply={(id, t) => add(id, t)}
              canReply={canReply}
              onRequireLogin={onRequireLogin}
              onReport={onReportReply}
            />
          ))}
        </ul>
      )}
      {hidden > 0 && <p className="nb-thread__more">+ {hidden} earlier replies in this thread</p>}
    </section>
  );
}

/* ─────────────────────────── Create post modal ─────────────────────────── */

export interface NewPostInput {
  kind: DiscussionKind;
  theme: ThemeKey;
  title: string;
  excerpt: string;
}

export function CreatePostModal({
  onClose,
  onPublish,
  onSaveDraft,
  postsLeft = 3,
  postLimit = 3,
  repliesLeft = 20,
}: {
  postsLeft?: number;
  postLimit?: number;
  repliesLeft?: number;
  onClose: () => void;
  onPublish: (p: NewPostInput) => void;
  onSaveDraft: (p: NewPostInput) => void;
}) {
  const [kind, setKind] = useState<DiscussionKind>('Idea Pitch');
  const [theme, setTheme] = useState<ThemeKey>('Education');
  const [title, setTitle] = useState('');
  const [excerpt, setExcerpt] = useState('');
  const titleRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    titleRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const valid = title.trim().length >= 8;
  const payload = { kind, theme, title: title.trim(), excerpt: excerpt.trim() };

  return (
    <div className="nb-modal" role="dialog" aria-modal="true" aria-labelledby="nb-create-title" onClick={onClose}>
      <div className="nb-modal__card" onClick={(e) => e.stopPropagation()}>
        <header className="nb-modal__head">
          <h3 id="nb-create-title">✍️ CREATE POST</h3>
          <button type="button" onClick={onClose} aria-label="Close">
            <X size={20} strokeWidth={3} />
          </button>
        </header>

        <div className="nb-modal__body">
          <label className="nb-field-label">Post type</label>
          <div className="nb-chip-row">
            {(Object.keys(KIND_STYLES) as DiscussionKind[]).map((k) => (
              <button
                key={k}
                type="button"
                className={`nb-chip nb-chip--select${kind === k ? ' is-on nb-chip--tint' : ''}`}
                style={kind === k ? { ['--chip-bg' as string]: KIND_STYLES[k].bg } : undefined}
                onClick={() => setKind(k)}
              >
                {KIND_STYLES[k].emoji} {k}
              </button>
            ))}
          </div>

          <label className="nb-field-label">Theme</label>
          <div className="nb-chip-row">
            {(Object.keys(THEME_COLORS) as ThemeKey[]).map((t) => (
              <button
                key={t}
                type="button"
                className={`nb-chip nb-chip--select${theme === t ? ' is-on nb-chip--tint' : ''}`}
                style={theme === t ? { ['--chip-bg' as string]: THEME_COLORS[t].bg } : undefined}
                onClick={() => setTheme(t)}
              >
                {THEME_COLORS[t].emoji} {t}
              </button>
            ))}
          </div>

          <label className="nb-field-label" htmlFor="nb-title">
            Title
          </label>
          <input
            id="nb-title"
            ref={titleRef}
            className="nb-input"
            value={title}
            maxLength={120}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. Free coding bootcamp for slum kids"
          />

          <label className="nb-field-label" htmlFor="nb-body">
            Details
          </label>
          <textarea
            id="nb-body"
            className="nb-input nb-input--area"
            value={excerpt}
            maxLength={600}
            onChange={(e) => setExcerpt(e.target.value)}
            placeholder="What's the idea? What do you need — people, place, materials?"
          />
          <p className="nb-hint">
            AI moderation checks every post before publishing · <b>{postsLeft} of {postLimit} posts left today</b> · {repliesLeft} replies left
          </p>
        </div>

        <footer className="nb-modal__foot">
          <button type="button" className="nb-btn nb-btn--ghost" disabled={!title.trim()} onClick={() => onSaveDraft(payload)}>
            Save draft
          </button>
          <button type="button" className="nb-btn nb-btn--blue" disabled={!valid || postsLeft <= 0} onClick={() => onPublish(payload)}>
            Publish <ArrowRight size={16} />
          </button>
        </footer>
      </div>
    </div>
  );
}
