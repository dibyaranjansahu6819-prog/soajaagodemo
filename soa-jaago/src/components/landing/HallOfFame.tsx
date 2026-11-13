import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Trophy, Star, UserRound } from 'lucide-react';
import { LEGENDS } from '../../data/mockData';
import MagicBento from '../ui/MagicBento';
import './HallOfFame.css';

interface LeaderboardLegend {
  id: string;
  name: string;
  org: string;
  deptBadge: string;
  avatar: string;
  score: number;
  hours: number;
  missions: number;
  quote: string;
  delta: { type: 'up' | 'down' | 'same'; val: number };
}

const ENRICHED_LEGENDS: LeaderboardLegend[] = [
  {
    ...LEGENDS[0],
    deptBadge: 'ITER CSE',
    delta: { type: 'up', val: 2 }
  },
  {
    ...LEGENDS[1],
    deptBadge: 'Chandaka Eco',
    delta: { type: 'down', val: 1 }
  },
  {
    ...LEGENDS[2],
    deptBadge: 'Faculty Advisor',
    delta: { type: 'same', val: 0 }
  },
  {
    ...LEGENDS[3],
    deptBadge: 'ITER ECE',
    delta: { type: 'up', val: 1 }
  }
];

/** Portrait slots — fill `image` and `name` as photos of honoured people arrive. */
const HONOUR_SLOTS: { id: string; role: string; name: string; image?: string; accent: string }[] = [
  { id: 'h1', role: 'Founding Patron', name: 'To be announced', accent: '#245BC1' },
  { id: 'h2', role: 'Faculty Mentor', name: 'To be announced', accent: '#f59e0b' },
  { id: 'h3', role: 'Community Leader', name: 'To be announced', accent: '#16a34a' },
  { id: 'h4', role: 'Distinguished Guest', name: 'To be announced', accent: '#8b5cf6' }
];

export default function HallOfFame() {
  const [selectedSeason, setSelectedSeason] = useState<'2026-27' | 'all-time'>('2026-27');

  const top3 = ENRICHED_LEGENDS.slice(0, 3);
  // Reorder for podium presentation: [Rank 2 (Silver), Rank 1 (Gold), Rank 3 (Bronze)]
  const podium = [
    { ...top3[1], medal: 'silver' as const, place: 2 },
    { ...top3[0], medal: 'gold' as const, place: 1 },
    { ...top3[2], medal: 'bronze' as const, place: 3 }
  ];

  // Magic Bento cursor tracking for the leaderboard card board
  const handleBoardPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'touch') return;
    const board = e.currentTarget;
    const rect = board.getBoundingClientRect();
    board.style.setProperty('--pointer-x', `${e.clientX - rect.left}px`);
    board.style.setProperty('--pointer-y', `${e.clientY - rect.top}px`);
    board.dataset.pointerActive = 'true';
  };

  const handleBoardPointerLeave = (e: React.PointerEvent<HTMLDivElement>) => {
    delete e.currentTarget.dataset.pointerActive;
  };

  return (
    <section className="hof-section" id="hall-of-fame" aria-labelledby="hof-title">
      <div className="hof-container">
        {/* Header Bar */}
        <header className="hof-header">
          <div className="hof-header-left">
            <div className="hof-trophy-badge" aria-hidden="true">
              <Trophy size={26} className="hof-gold-icon" />
            </div>
            <div>
              <span className="hof-kicker">ANNUAL HONORS</span>
              <h2 className="hof-title" id="hof-title">
                Hall of Fame <span>— JAAGO Legends</span>
              </h2>
              <p className="hof-subtitle">Champions of Community Impact • Academic Year 2026–27</p>
            </div>
          </div>

          <div className="hof-header-right">
            <div className="hof-season-toggle" role="tablist" aria-label="Leaderboard Period">
              <button
                type="button"
                role="tab"
                aria-selected={selectedSeason === '2026-27'}
                className={`hof-toggle-btn ${selectedSeason === '2026-27' ? 'active' : ''}`}
                onClick={() => setSelectedSeason('2026-27')}
              >
                Year 2026–27
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={selectedSeason === 'all-time'}
                className={`hof-toggle-btn ${selectedSeason === 'all-time' ? 'active' : ''}`}
                onClick={() => setSelectedSeason('all-time')}
              >
                All-Time
              </button>
            </div>
            <Link to="/legends" className="hof-view-all">
              View Complete Rankings <span aria-hidden="true">→</span>
            </Link>
          </div>
        </header>

        {/* Compact Trophy Leaderboard Card Board with Magic Bento */}
        <div
          className="hof-card-board"
          onPointerMove={handleBoardPointerMove}
          onPointerLeave={handleBoardPointerLeave}
        >
          {/* Top 3 Podium Area — Compact & Layered */}
          <div className="hof-podium-area">
            <div className="hof-podium-label">TOP CHANGEMAKERS</div>
            <div className="hof-podium-stage">
              {podium.map((champ) => (
                <div key={champ.id} className={`hof-podium-step step-${champ.medal}`}>
                  {/* Avatar + Crown */}
                  <div className="hof-avatar-shell">
                    {champ.place === 1 && (
                      <span className="hof-crown" aria-label="1st Place Crown">
                        👑
                      </span>
                    )}
                    <img
                      src={champ.avatar}
                      alt={champ.name}
                      className="hof-avatar"
                      loading="lazy"
                    />
                    <span className={`hof-medal-pill pill-${champ.medal}`}>
                      {champ.place === 1 ? '🥇 1st' : champ.place === 2 ? '🥈 2nd' : '🥉 3rd'}
                    </span>
                  </div>

                  <h3 className="hof-champ-name">{champ.name}</h3>
                  <div className="hof-champ-badges">
                    <span className="hof-micro-dept">{champ.deptBadge}</span>
                  </div>

                  <div className="hof-champ-metric">
                    <Star size={13} className="hof-star" />
                    <span>{champ.missions} missions</span>
                  </div>

                  {/* Refined Frosted Metallic Pedestal Step */}
                  <div className={`hof-pedestal-bar bar-${champ.medal}`}>
                    <span className="hof-pedestal-rank">{champ.place}</span>
                    <span className="hof-pedestal-hours">{champ.hours}+ hrs</span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Honour Wall — portrait slots for distinguished people (images added later) */}
          <div className="hof-honour-wall">
            <div className="hof-podium-label">HONOUR WALL</div>
            <MagicBento columns={4} rowHeight={260} gap={16} radius={18} className="hof-honour-grid">
              {HONOUR_SLOTS.map((slot) => (
                <article
                  key={slot.id}
                  className="magic-bento-card hof-honour-card"
                  style={{ '--card-accent': slot.accent } as React.CSSProperties}
                >
                  <span className="magic-bento-card__glare" aria-hidden="true" />
                  <div className="hof-honour-card__frame">
                    {slot.image ? (
                      <img src={slot.image} alt={slot.name} loading="lazy" />
                    ) : (
                      <span className="hof-honour-card__placeholder" aria-hidden="true">
                        <UserRound size={34} strokeWidth={1.6} />
                      </span>
                    )}
                  </div>
                  <div className="hof-honour-card__meta">
                    <span className="hof-honour-card__role">{slot.role}</span>
                    <span className="hof-honour-card__name">{slot.name}</span>
                  </div>
                </article>
              ))}
            </MagicBento>
          </div>
        </div>
      </div>
    </section>
  );
}
