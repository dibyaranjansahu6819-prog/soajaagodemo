import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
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
import { usePledges, useStats, statText } from '../../lib/publicData';
import { NOT_UPDATED } from '../../lib/demoContent';
import { useSession } from '../../member/memberAuth';
import { apiDelete, apiGet, apiPost, errorMessage } from '../../lib/api';
import { clearApiCache } from '../../lib/useApi';
import './PledgeDonate.css';

const DONATION_CATEGORIES = [
  {
    id: 'books',
    icon: BookOpen,
    title: 'Old Books',
    desc: 'Textbooks, novels & prep notes'
  },
  {
    id: 'clothes',
    icon: Shirt,
    title: 'Clean Clothes',
    desc: 'Wearable winter & daily garments'
  },
  {
    id: 'stationery',
    icon: Package,
    title: 'School Kits',
    desc: 'Bags, notebooks & pencil boxes'
  },
  {
    id: 'saplings',
    icon: Sprout,
    title: 'Native Saplings',
    desc: 'Neem, Peepal, Mango & medicinal'
  }
];

interface Challenge {
  id: string;
  title: string;
  days: number;
  cause: string;
  proof: string;
}

export default function PledgeDonate() {
  const navigate = useNavigate();
  const session = useSession();
  const signedIn = session.status === 'in';
  const { data: EXTENDED_PLEDGES } = usePledges();
  const { data: GLOBAL_STATS, empty: noStats } = useStats();
  const pledgesTaken = statText(GLOBAL_STATS, noStats, 'pledgesTaken', { sample: true });
  const donorsText = noStats ? NOT_UPDATED : `${GLOBAL_STATS.donors.toLocaleString()} / 500`;

  // Carousel State — Single card per slide for compact left pledge space
  const [pledgeIdx, setPledgeIdx] = useState(0);
  const maxIdx = Math.max(0, EXTENDED_PLEDGES.length - 1);
  const prev = () => setPledgeIdx((i) => Math.max(0, i - 1));
  const next = () => setPledgeIdx((i) => Math.min(maxIdx, i + 1));

  // Likes: the server keeps the counters; members like or unlike each card once
  const [likes, setLikes] = useState<Record<string, { count: number; active: boolean }>>({});
  useEffect(() => {
    if (!signedIn) return;
    apiGet<{ ids: (number | string)[] }>('me/pledge-likes/')
      .then((r) => setLikes((cur) => ({ ...cur, ...Object.fromEntries(r.ids.map((id) => [String(id), { count: cur[String(id)]?.count ?? 0, active: true }])) })))
      .catch(() => undefined);
  }, [signedIn]);

  const handleLike = async (id: string) => {
    if (!signedIn) return navigate('/login');
    const p = EXTENDED_PLEDGES.find((x) => x.id === id);
    const cur = likes[id] ?? { count: p?.likes ?? 0, active: false };
    setLikes((l) => ({ ...l, [id]: { count: cur.count + (cur.active ? -1 : 1), active: !cur.active } }));
    try {
      const r = cur.active ? await apiDelete<{ likes: number }>(`pledges/${id}/like/`) : await apiPost<{ likes: number }>(`pledges/${id}/like/`);
      setLikes((l) => ({ ...l, [id]: { count: r.likes, active: !cur.active } }));
      clearApiCache('public/pledges');
    } catch {
      setLikes((l) => ({ ...l, [id]: cur }));
    }
  };

  // Take a pledge: members pick one of the open challenges (member/challenges/) and the server records it.
  // Nothing is counted until a coordinator verifies the proof — there are no points.
  const [pledgeStep, setPledgeStep] = useState<'idle' | 'choosing' | 'claimed'>('idle');
  const [challenges, setChallenges] = useState<Challenge[]>([]);
  const [chosenPledge, setChosenPledge] = useState('');
  const [pledgeError, setPledgeError] = useState('');
  const [pledgeBusy, setPledgeBusy] = useState(false);

  const startPledge = async () => {
    if (!signedIn) return navigate('/login');
    setPledgeError('');
    try {
      const r = await apiGet<{ challenges: Challenge[] }>('member/challenges/');
      setChallenges(r.challenges);
      setChosenPledge(r.challenges[0]?.id ?? '');
      setPledgeStep('choosing');
    } catch (e) {
      setPledgeError(errorMessage(e));
    }
  };

  const claimPledge = async () => {
    if (!chosenPledge || pledgeBusy) return;
    setPledgeBusy(true);
    setPledgeError('');
    try {
      await apiPost('member/pledges/', { challengeId: chosenPledge });
      setPledgeStep('claimed');
    } catch (e) {
      setPledgeError(errorMessage(e));
    } finally {
      setPledgeBusy(false);
    }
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
                    {pledgesTaken} pledges taken
                  </span>
                </div>
                <div className="pd-social-proof">
                  <div className="pd-facepile" aria-hidden="true">
                    {EXTENDED_PLEDGES.slice(0, 3).map((p) => (
                      <img key={p.id} loading="lazy" decoding="async" src={p.avatar} alt="" />
                    ))}
                    {!noStats && GLOBAL_STATS.pledgesTaken > 0 && <span className="pd-facepile-more">+{Math.max(1, Math.round(GLOBAL_STATS.pledgesTaken / 1000))}k</span>}
                  </div>
                  <p className="pd-pledge__sub">
                    Join <strong>{pledgesTaken}</strong> who have pledged to make a difference.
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
                {EXTENDED_PLEDGES.length === 0 && <p className="pd-pledge__empty">Be the first to pledge.</p>}
                <div
                  className="pd-pledge__slider"
                  style={{ transform: `translateX(-${pledgeIdx * 100}%)` }}
                >
                  {EXTENDED_PLEDGES.map((p) => {
                    const likeData = likes[p.id] || { count: p.likes, active: false };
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
                            onClick={() => void handleLike(p.id)}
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

            {/* Take a pledge: pick an open challenge; a coordinator verifies the proof before it counts */}
            {pledgeStep === 'idle' && (
              <button type="button" className="pd-take-pledge-btn" onClick={() => void startPledge()}>
                <span className="pd-pledge-cta-inner">
                  <Heart size={18} className="pd-heartbeat-icon" fill="currentColor" />
                  <span>{signedIn ? 'Take a Pledge Today' : 'Sign in to take a pledge'}</span>
                </span>
              </button>
            )}
            {pledgeError && (
              <p className="pd-pledge__error" role="alert">
                {pledgeError}
              </p>
            )}

            {pledgeStep === 'choosing' && (
              <div className="pd-quick-pledge" role="group" aria-label="Choose your pledge">
                <span className="pd-quick-pledge__label">Pick one challenge</span>
                {challenges.length === 0 && <span>No challenges are open right now.</span>}
                {challenges.map((q) => (
                  <button
                    key={q.id}
                    type="button"
                    className={`pd-quick-option${chosenPledge === q.id ? ' is-picked' : ''}`}
                    onClick={() => setChosenPledge(q.id)}
                    aria-pressed={chosenPledge === q.id}
                  >
                    <span>
                      {q.title} · {q.days} days
                    </span>
                  </button>
                ))}
                <button type="button" className="pd-take-pledge-btn" onClick={() => void claimPledge()} disabled={!chosenPledge || pledgeBusy}>
                  <span className="pd-pledge-cta-inner">
                    <Check size={16} strokeWidth={3} />
                    <span>{pledgeBusy ? 'Saving…' : 'I Pledge'}</span>
                  </span>
                </button>
              </div>
            )}

            {pledgeStep === 'claimed' && (
              <div className="pd-claimed" role="status">
                <div>
                  <strong>Pledge taken!</strong>
                  <span>Send your proof from your dashboard before the deadline — a coordinator verifies it.</span>
                </div>
                <Link to="/dashboard?tab=learn" className="pd-claimed__link">
                  Open my dashboard <ArrowRight size={14} />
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

            {/* QR on the left in a large frame with its support text below; the four things to tick beside it */}
            <div className="pd-donate__body">
            {/* Sleek Compact QR Scan & Pickup Card */}
            <div className="pd-donate__qr-card">
              <div className="pd-qr-frame">
                <div className="pd-qr-guide top-left" />
                <div className="pd-qr-guide top-right" />
                <div className="pd-qr-guide bottom-left" />
                <div className="pd-qr-guide bottom-right" />
                <div className="pd-qr-scanline" />
                <QrCode size={112} strokeWidth={1.3} className="pd-qr-svg" />
              </div>
              <div className="pd-qr-info">
                <div className="pd-qr-badge">QUICK DROP-OFF</div>
                <h4 className="pd-qr-title">Scan to Schedule Doorstep Pickup</h4>
                <p className="pd-qr-desc">
                  Or find nearest JAAGO donation boxes at Campus 1, 3, 5 & SOA Hospital.
                </p>
              </div>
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
                      <span className="pd-donate__desc">{cat.desc}</span>
                    </div>
                  </div>
                );
              })}
            </div>

            </div>

            {/* Milestone Progress Bar */}
            <div className="pd-progress-box">
              <div className="pd-progress-label">
                <span>Donors so far: <strong>{donorsText}</strong></span>
                <span className="pd-pct">{Math.min(100, Math.round((GLOBAL_STATS.donors / 500) * 100))}% of the goal</span>
              </div>
              <div className="pd-progress-track">
                <div className="pd-progress-bar" style={{ width: `${Math.min(100, Math.round((GLOBAL_STATS.donors / 500) * 100))}%` }} />
              </div>
            </div>

            {/* White Pill High-Contrast CTA Button */}
            <Link to="/dashboard?tab=opportunities" className="pd-donor-pill-btn">
              <span>Become a Community Donor</span>
              <ArrowRight size={18} className="pd-pill-arrow" />
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}
