import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Heart,
  ChevronLeft,
  ChevronRight,
  BookOpen,
  Shirt,
  Package,
  Sprout,
  Check,
  QrCode,
  ArrowRight,
  Flame,
  CheckCircle2,
  Sparkles,
  Gift
} from 'lucide-react';
import { GLOBAL_STATS } from '../../data/mockData';
import './PledgeDonate.css';

interface PledgeItem {
  id: string;
  name: string;
  role: string;
  avatar: string;
  date: string;
  relativeTime: string;
  category: string;
  categoryEmoji: string;
  pledge: string;
  initialLikes: number;
}

const EXTENDED_PLEDGES: PledgeItem[] = [
  {
    id: 'p1',
    name: 'Priya Sahu',
    role: 'Student, ITER CSE',
    avatar: 'https://images.unsplash.com/photo-1438761681033-6461ffad8d80?w=120&h=120&fit=crop&crop=face',
    date: '10 Mar 2026',
    relativeTime: '2 hours ago',
    category: 'Community Teaching',
    categoryEmoji: '📚',
    pledge: 'I pledge to volunteer 2 hours every weekend teaching foundational math to underprivileged children in Sundarpada.',
    initialLikes: 24
  },
  {
    id: 'p2',
    name: 'Arjun Das',
    role: 'Volunteer Lead, SOM',
    avatar: 'https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?w=120&h=120&fit=crop&crop=face',
    date: '08 Mar 2026',
    relativeTime: '1 day ago',
    category: 'Mentorship',
    categoryEmoji: '🤝',
    pledge: 'I pledge to guide, support and mentor at least 3 high school dropouts back onto their academic pathways this semester.',
    initialLikes: 38
  },
  {
    id: 'p3',
    name: 'Neha Verma',
    role: 'Eco Club, SOA Env',
    avatar: 'https://images.unsplash.com/photo-1544005313-94ddf0286df2?w=120&h=120&fit=crop&crop=face',
    date: '06 Mar 2026',
    relativeTime: '2 days ago',
    category: 'Green Campus',
    categoryEmoji: '🌱',
    pledge: 'I pledge to plant at least 5 native saplings every quarter and inspire 10 campus friends to maintain them.',
    initialLikes: 42
  },
  {
    id: 'p4',
    name: 'Vikram Singh',
    role: 'Youth Ambassador',
    avatar: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=120&h=120&fit=crop&crop=face',
    date: '04 Mar 2026',
    relativeTime: '3 days ago',
    category: 'Resource Drives',
    categoryEmoji: '📦',
    pledge: 'I pledge to organize monthly book & stationery drives across hostel blocks so zero study material goes to waste.',
    initialLikes: 29
  }
];

// 10-second pledge templates — one tap to commit, +10 JAAGO score on sign-in
const QUICK_PLEDGES = [
  { id: 'q1', emoji: '⏰', text: 'I will volunteer 2 hours this month.' },
  { id: 'q2', emoji: '🌱', text: 'I will plant and care for one sapling.' },
  { id: 'q3', emoji: '📚', text: 'I will donate my old books this semester.' }
];

const PENDING_PLEDGE_KEY = 'jaago_pending_pledge';

const DONATION_CATEGORIES = [
  {
    id: 'books',
    icon: BookOpen,
    title: 'Old Books',
    count: '1,420+ books collected',
    desc: 'Textbooks, novels & prep notes'
  },
  {
    id: 'clothes',
    icon: Shirt,
    title: 'Clean Clothes',
    count: '890+ clothes donated',
    desc: 'Wearable winter & daily garments'
  },
  {
    id: 'stationery',
    icon: Package,
    title: 'School Kits',
    count: '460+ kits distributed',
    desc: 'Bags, notebooks & pencil boxes'
  },
  {
    id: 'saplings',
    icon: Sprout,
    title: 'Native Saplings',
    count: '1,850+ saplings planted',
    desc: 'Neem, Peepal, Mango & medicinal'
  }
];

export default function PledgeDonate() {
  // Carousel State — Single card per slide for compact left pledge space
  const [pledgeIdx, setPledgeIdx] = useState(0);
  const maxIdx = Math.max(0, EXTENDED_PLEDGES.length - 1);
  const prev = () => setPledgeIdx((i) => Math.max(0, i - 1));
  const next = () => setPledgeIdx((i) => Math.min(maxIdx, i + 1));

  // Likes Counter State
  const [likes, setLikes] = useState<Record<string, { count: number; active: boolean }>>(() => {
    const map: Record<string, { count: number; active: boolean }> = {};
    EXTENDED_PLEDGES.forEach((p) => {
      map[p.id] = { count: p.initialLikes, active: false };
    });
    return map;
  });

  const handleLike = (id: string) => {
    setLikes((prev) => {
      const item = prev[id] || { count: 0, active: false };
      return {
        ...prev,
        [id]: {
          count: item.active ? item.count - 1 : item.count + 1,
          active: !item.active
        }
      };
    });
  };

  // 10-second pledge flow: idle → choosing → claimed (points credited after login)
  const [pledgeStep, setPledgeStep] = useState<'idle' | 'choosing' | 'claimed'>(() => {
    try {
      return localStorage.getItem(PENDING_PLEDGE_KEY) ? 'claimed' : 'idle';
    } catch {
      return 'idle';
    }
  });
  const [chosenPledge, setChosenPledge] = useState(QUICK_PLEDGES[0].id);

  const claimPledge = () => {
    const pledge = QUICK_PLEDGES.find((q) => q.id === chosenPledge) ?? QUICK_PLEDGES[0];
    try {
      localStorage.setItem(
        PENDING_PLEDGE_KEY,
        JSON.stringify({ pledge: pledge.text, points: 10, at: new Date().toISOString() })
      );
    } catch {
      /* storage unavailable — reward still shown for this visit */
    }
    setPledgeStep('claimed');
  };

  // Donation item selection state
  const [selectedItems, setSelectedItems] = useState<string[]>(['books', 'clothes']);

  const toggleItem = (id: string) => {
    setSelectedItems((prev) =>
      prev.includes(id) ? prev.filter((i) => i !== id) : [...prev, id]
    );
  };

  return (
    <section className="pledge-donate" id="pledge-donate">
      <div className="container">
        {/* Finish-line reward: gives visitors a reason to reach the bottom */}
        <div className="pd-reward-badge" role="note">
          <span className="pd-reward-gift" aria-hidden="true">
            <Gift size={18} strokeWidth={2.4} />
          </span>
          <span>
            <strong>First Step:</strong> Take a 10-second pledge and{' '}
            <span className="pd-reward-points">join the movement</span>
          </span>
        </div>

        <div className="pd-grid">
          {/* ================= LEFT: REFACTORED PLEDGE WALL ================= */}
          <div className="pd-pledge card">
            {/* Header with Glowing Badge & Social Proof */}
            <div className="pd-pledge__header">
              <div className="pd-heart-badge" aria-hidden="true">
                <Heart size={22} className="pd-heart-icon" fill="currentColor" />
              </div>
              <div className="pd-pledge__header-text">
                <div className="pd-pledge__top-row">
                  <h3 className="pd-pledge__title">Pledge Wall</h3>
                  <span className="pd-live-chip">
                    <Flame size={12} className="pd-flame-icon" />
                    24 pledged this week
                  </span>
                </div>
                <div className="pd-social-proof">
                  <div className="pd-facepile" aria-hidden="true">
                    <img loading="lazy" decoding="async"
                      src="https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=50&h=50&fit=crop&crop=face"
                      alt="Pledger avatar"
                    />
                    <img loading="lazy" decoding="async"
                      src="https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=50&h=50&fit=crop&crop=face"
                      alt="Pledger avatar"
                    />
                    <img loading="lazy" decoding="async"
                      src="https://images.unsplash.com/photo-1517841905240-472988babdf9?w=50&h=50&fit=crop&crop=face"
                      alt="Pledger avatar"
                    />
                    <span className="pd-facepile-more">+{Math.round(GLOBAL_STATS.pledgesTaken / 1000)}k</span>
                  </div>
                  <p className="pd-pledge__sub">
                    Join <strong>{GLOBAL_STATS.pledgesTaken.toLocaleString()}+</strong> who have pledged to make a difference.
                  </p>
                </div>
              </div>
            </div>

            {/* Carousel Slider */}
            <div className="pd-pledge__carousel">
              <button
                type="button"
                className="pd-arrow"
                onClick={prev}
                disabled={pledgeIdx === 0}
                aria-label="Previous pledges"
              >
                <ChevronLeft size={18} />
              </button>

              <div className="pd-pledge__track">
                <div
                  className="pd-pledge__slider"
                  style={{ transform: `translateX(-${pledgeIdx * 100}%)` }}
                >
                  {EXTENDED_PLEDGES.map((p) => {
                    const likeData = likes[p.id] || { count: p.initialLikes, active: false };
                    return (
                      <div key={p.id} className="pd-pledge__card">
                        <span className="pd-quote-deco" aria-hidden="true">“</span>

                        {/* Top Category Badge */}
                        <div className="pd-card-top">
                          <span className="pd-card-category">
                            <span>{p.categoryEmoji}</span>
                            <span>{p.category}</span>
                          </span>
                          <span className="pd-card-time">{p.relativeTime}</span>
                        </div>

                        {/* User Identity Row */}
                        <div className="pd-card-user">
                          <div className="pd-avatar-wrapper">
                            <img loading="lazy" decoding="async" src={p.avatar} alt={p.name} className="pd-pledge__avatar" />
                            <CheckCircle2 size={13} className="pd-verified-badge" />
                          </div>
                          <div className="pd-user-info">
                            <span className="pd-pledge__name">{p.name}</span>
                            <span className="pd-pledge__role">{p.role}</span>
                          </div>
                        </div>

                        {/* Stylized Italic Pledge Quote */}
                        <p className="pd-pledge__text">“{p.pledge}”</p>

                        {/* Card Bottom / Interactive Likes */}
                        <div className="pd-card-footer">
                          <button
                            type="button"
                            className={`pd-like-btn ${likeData.active ? 'liked' : ''}`}
                            onClick={() => handleLike(p.id)}
                            aria-label={`Like pledge by ${p.name}`}
                          >
                            <Heart
                              size={14}
                              className={`pd-like-icon ${likeData.active ? 'heart-pop' : ''}`}
                              fill={likeData.active ? 'currentColor' : 'none'}
                            />
                            <span>{likeData.count}</span>
                          </button>
                          <span className="pd-card-date">{p.date}</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <button
                type="button"
                className="pd-arrow"
                onClick={next}
                disabled={pledgeIdx === maxIdx}
                aria-label="Next pledges"
              >
                <ChevronRight size={18} />
              </button>
            </div>

            {/* Expanding Pagination Pill */}
            <div className="pd-pledge__dots" role="tablist" aria-label="Pledge pages">
              {EXTENDED_PLEDGES.slice(0, maxIdx + 1).map((_, i) => (
                <button
                  key={i}
                  type="button"
                  className={`pd-dot${i === pledgeIdx ? ' active' : ''}`}
                  onClick={() => setPledgeIdx(i)}
                  aria-label={`Go to slide ${i + 1}`}
                />
              ))}
            </div>

            {/* 10-second pledge → instant +10 reward */}
            {pledgeStep === 'idle' && (
              <button type="button" className="pd-take-pledge-btn" onClick={() => setPledgeStep('choosing')}>
                <span className="pd-pledge-cta-inner">
                  <Heart size={18} className="pd-heartbeat-icon" fill="currentColor" />
                  <span>Take a Pledge Today</span>
                  <span className="pd-cta-points">+10</span>
                </span>
              </button>
            )}

            {pledgeStep === 'choosing' && (
              <div className="pd-quick-pledge" role="group" aria-label="Choose your pledge">
                <span className="pd-quick-pledge__label">Pick one — takes 10 seconds</span>
                {QUICK_PLEDGES.map((q) => (
                  <button
                    key={q.id}
                    type="button"
                    className={`pd-quick-option${chosenPledge === q.id ? ' is-picked' : ''}`}
                    onClick={() => setChosenPledge(q.id)}
                    aria-pressed={chosenPledge === q.id}
                  >
                    <span aria-hidden="true">{q.emoji}</span>
                    <span>{q.text}</span>
                  </button>
                ))}
                <button type="button" className="pd-take-pledge-btn" onClick={claimPledge}>
                  <span className="pd-pledge-cta-inner">
                    <Check size={16} strokeWidth={3} />
                    <span>I Pledge — Claim +10</span>
                  </span>
                </button>
              </div>
            )}

            {pledgeStep === 'claimed' && (
              <div className="pd-claimed" role="status">
                <span className="pd-claimed__burst" aria-hidden="true">+10</span>
                <div>
                  <strong>Pledge saved! Your +10 JAAGO Score is reserved.</strong>
                  <span>Sign in to add it to your profile and unlock 🌟 Awakened at 50 pts.</span>
                </div>
                <Link to="/login" className="pd-claimed__link">
                  Claim it now <ArrowRight size={14} />
                </Link>
              </div>
            )}
          </div>

          {/* ================= RIGHT: REVAMPED DONOR BOX ================= */}
          <div className="pd-donate">
            <div className="pd-donate__header">
              <span className="pd-donate__kicker">
                <Sparkles size={12} />
                IN-KIND GIVING • ZERO CASH REQUIRED
              </span>
              <h3 className="pd-donate__heading">HELP WITH WHAT YOU HAVE</h3>
              <p className="pd-donate__sub">
                JAAGO doesn't ask for money. We ask for what matters to create real smiles.
              </p>
            </div>

            {/* Interactive Donation Tiles with Lucide Icons */}
            <div className="pd-donate__items" role="group" aria-label="Select items to donate">
              {DONATION_CATEGORIES.map((cat) => {
                const IconComponent = cat.icon;
                const isSelected = selectedItems.includes(cat.id);
                return (
                  <div
                    key={cat.id}
                    className={`pd-donate__item ${isSelected ? 'selected' : ''}`}
                    onClick={() => toggleItem(cat.id)}
                    role="checkbox"
                    aria-checked={isSelected}
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === ' ' || e.key === 'Enter') {
                        e.preventDefault();
                        toggleItem(cat.id);
                      }
                    }}
                  >
                    <div className="pd-donate__icon-badge">
                      <IconComponent size={20} strokeWidth={2.2} />
                    </div>
                    <div className="pd-donate__item-text">
                      <div className="pd-donate__item-top">
                        <strong>{cat.title}</strong>
                        {isSelected && (
                          <span className="pd-check-indicator" aria-label="Selected">
                            <Check size={12} strokeWidth={3} />
                          </span>
                        )}
                      </div>
                      <span className="pd-donate__count">{cat.count}</span>
                      <span className="pd-donate__desc">{cat.desc}</span>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Sleek Compact QR Scan & Pickup Card */}
            <div className="pd-donate__qr-card">
              <div className="pd-qr-frame">
                <div className="pd-qr-guide top-left" />
                <div className="pd-qr-guide top-right" />
                <div className="pd-qr-guide bottom-left" />
                <div className="pd-qr-guide bottom-right" />
                <div className="pd-qr-scanline" />
                <QrCode size={48} strokeWidth={1.5} className="pd-qr-svg" />
              </div>
              <div className="pd-qr-info">
                <div className="pd-qr-badge">QUICK DROP-OFF</div>
                <h4 className="pd-qr-title">Scan to Schedule Doorstep Pickup</h4>
                <p className="pd-qr-desc">
                  Or find nearest JAAGO donation boxes at Campus 1, 3, 5 & SOA Hospital.
                </p>
              </div>
            </div>

            {/* Milestone Progress Bar */}
            <div className="pd-progress-box">
              <div className="pd-progress-label">
                <span>Monthly Target: <strong>{GLOBAL_STATS.donors} / 500 Donors</strong></span>
                <span className="pd-pct">68% completed this month</span>
              </div>
              <div className="pd-progress-track">
                <div className="pd-progress-bar" style={{ width: '68%' }} />
              </div>
            </div>

            {/* White Pill High-Contrast CTA Button */}
            <Link to="/login" className="pd-donor-pill-btn">
              <span>Become a Community Donor</span>
              <ArrowRight size={18} className="pd-pill-arrow" />
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
