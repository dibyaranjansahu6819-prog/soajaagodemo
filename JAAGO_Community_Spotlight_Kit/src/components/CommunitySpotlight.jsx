import React, { useMemo, useState } from 'react';
import './CommunitySpotlight.css';

function ActionIcon({ type }) {
  const common = {
    width: 19,
    height: 19,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.9,
    strokeLinecap: 'round',
    strokeLinejoin: 'round',
    'aria-hidden': true
  };

  if (type === 'upvote') {
    return (
      <svg {...common}>
        <path d="M7 10v11H4V10h3Z" />
        <path d="M7 10 12 3c.7-.9 2.2-.4 2.2.8V9H19a2 2 0 0 1 2 2l-1.2 7a2 2 0 0 1-2 1.7H7" />
      </svg>
    );
  }
  if (type === 'replies') {
    return (
      <svg {...common}>
        <path d="M21 11.5a8.4 8.4 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.4 8.4 0 0 1-3.8-.9L3 21l1.9-5.7a8.4 8.4 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.4 8.4 0 0 1 3.8-.9h.5a8.5 8.5 0 0 1 8 8v.5Z" />
      </svg>
    );
  }
  return (
    <svg {...common}>
      <circle cx="18" cy="5" r="3" />
      <circle cx="6" cy="12" r="3" />
      <circle cx="18" cy="19" r="3" />
      <path d="m8.7 10.7 6.6-4.4M8.7 13.3l6.6 4.4" />
    </svg>
  );
}

function initialsFromName(name = '') {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0] || '')
    .join('')
    .toUpperCase();
}

function ContributorCard({ contributor, onReply, onShare, onViewProfile, onUpvote }) {
  const [upvoted, setUpvoted] = useState(false);
  const [upvoteCount, setUpvoteCount] = useState(contributor.upvotes ?? 0);
  const [shareCount, setShareCount] = useState(contributor.shares ?? 0);
  const [notice, setNotice] = useState('');
  const initials = contributor.initials || initialsFromName(contributor.name);

  const handleUpvote = () => {
    const nextValue = !upvoted;
    setUpvoted(nextValue);
    setUpvoteCount((count) => Math.max(0, count + (nextValue ? 1 : -1)));
    onUpvote?.(contributor, nextValue);
  };

  const handleReply = () => {
    if (onReply) {
      onReply(contributor);
      return;
    }
    setNotice('Connect this action to your discussion/replies panel.');
  };

  const handleShare = async () => {
    if (onShare) {
      onShare(contributor);
      setShareCount((count) => count + 1);
      return;
    }

    const shareUrl = contributor.profileUrl
      ? new URL(contributor.profileUrl, window.location.origin).toString()
      : window.location.href;
    const shareData = {
      title: `${contributor.name} | JAAGO Community`,
      text: contributor.contribution,
      url: shareUrl
    };

    try {
      if (navigator.share) {
        await navigator.share(shareData);
      } else if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(shareUrl);
        setNotice('Profile link copied.');
      } else {
        setNotice(shareUrl);
      }
      setShareCount((count) => count + 1);
    } catch (error) {
      if (error?.name !== 'AbortError') setNotice('Sharing is unavailable in this browser.');
    }
  };

  const handleViewProfile = () => {
    if (onViewProfile) {
      onViewProfile(contributor);
    } else if (contributor.profileUrl) {
      window.location.href = contributor.profileUrl;
    } else {
      setNotice('Add a profileUrl or connect onViewProfile to open this profile.');
    }
  };

  return (
    <article
      className="jaago-profile-card"
      style={{ '--profile-header': contributor.headerColor || '#f5e642' }}
      aria-label={`${contributor.name}, ${contributor.category} contributor`}
    >
      <div className="jaago-profile-cover" data-watermark={initials}>
        <span className="jaago-category-badge">{contributor.category}</span>
        <div className="jaago-profile-photo" aria-label={`${contributor.name} profile photo`}>
          <img
            src={contributor.avatarUrl}
            alt={`${contributor.name}`}
            loading="lazy"
            onError={(event) => event.currentTarget.parentElement.classList.add('is-fallback')}
          />
          <span aria-hidden="true">{initials}</span>
        </div>
      </div>

      <div className="jaago-profile-body">
        <div className="jaago-profile-handle">{contributor.handle}</div>
        <h3 className="jaago-profile-name">{contributor.name}</h3>
        <p className="jaago-profile-bio">{contributor.contribution}</p>
      </div>

      <div className="jaago-profile-actions" aria-label="Community engagement">
        <button
          className={`jaago-profile-action${upvoted ? ' is-active' : ''}`}
          type="button"
          onClick={handleUpvote}
          aria-pressed={upvoted}
          aria-label={`${upvoteCount} upvotes`}
        >
          <span className="jaago-action-value"><ActionIcon type="upvote" />{upvoteCount}</span>
          <span className="jaago-action-label">Upvotes</span>
        </button>
        <button
          className="jaago-profile-action"
          type="button"
          onClick={handleReply}
          aria-label={`${contributor.replies ?? 0} replies`}
        >
          <span className="jaago-action-value"><ActionIcon type="replies" />{contributor.replies ?? 0}</span>
          <span className="jaago-action-label">Replies</span>
        </button>
        <button
          className="jaago-profile-action"
          type="button"
          onClick={handleShare}
          aria-label={`Share profile, ${shareCount} shares`}
        >
          <span className="jaago-action-value"><ActionIcon type="share" />{shareCount}</span>
          <span className="jaago-action-label">Share</span>
        </button>
      </div>

      <button className="jaago-profile-button" type="button" onClick={handleViewProfile}>
        + VIEW PROFILE
      </button>
      {notice && (
        <div className="jaago-card-notice" role="status">
          <span>{notice}</span>
          <button type="button" onClick={() => setNotice('')} aria-label="Dismiss message">×</button>
        </div>
      )}
    </article>
  );
}

export default function CommunitySpotlight({
  contributors = [],
  eyebrow = 'COMMUNITY',
  title = 'Community Spotlight',
  highlight = 'Top Contributors This Week',
  viewAllLabel = 'View All Contributors',
  viewAllHref = '#community',
  onViewAll,
  onReply,
  onShare,
  onViewProfile,
  onUpvote,
  className = ''
}) {
  const items = useMemo(() => contributors, [contributors]);

  return (
    <section className={`jaago-community-spotlight ${className}`} aria-labelledby="jaago-community-title">
      <div className="jaago-community-heading">
        <div className="jaago-community-heading-main">
          <span className="jaago-community-eyebrow">{eyebrow}</span>
          <div className="jaago-community-title-row">
            <h2 id="jaago-community-title">{title}</h2>
            <span className="jaago-community-highlight"><span aria-hidden="true">✦</span>{highlight}</span>
          </div>
        </div>
        {onViewAll ? (
          <button className="jaago-community-view-all" type="button" onClick={onViewAll}>
            {viewAllLabel} <span aria-hidden="true">→</span>
          </button>
        ) : (
          <a className="jaago-community-view-all" href={viewAllHref}>
            {viewAllLabel} <span aria-hidden="true">→</span>
          </a>
        )}
      </div>

      <div className="jaago-community-grid">
        {items.map((contributor) => (
          <ContributorCard
            key={contributor.id || contributor.handle || contributor.name}
            contributor={contributor}
            onReply={onReply}
            onShare={onShare}
            onViewProfile={onViewProfile}
            onUpvote={onUpvote}
          />
        ))}
      </div>
    </section>
  );
}
