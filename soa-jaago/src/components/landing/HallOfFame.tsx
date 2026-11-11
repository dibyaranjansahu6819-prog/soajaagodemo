import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Trophy, Award, Clock, Star, TrendingUp, TrendingDown, Minus } from 'lucide-react';
import { LEGENDS, VERIFIED_RECORDS } from '../../data/mockData';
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
                    <span>{champ.score} pts</span>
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

          {/* Lower Rankings Table / List */}
          <div className="hof-rankings-table">
            <div className="hof-table-header">
              <span className="col-rank">Rank</span>
              <span className="col-user">Legend & Department</span>
              <span className="col-hours">Verified Hours</span>
              <span className="col-points">Impact Score</span>
            </div>

            <div className="hof-table-rows">
              {ENRICHED_LEGENDS.map((legend, idx) => (
                <div key={legend.id} className={`hof-table-row ${idx === 0 ? 'top-row' : ''}`}>
                  <div className="col-rank">
                    <div className="rank-wrapper">
                      {idx === 0 ? (
                        <span className="rank-badge gold">1</span>
                      ) : idx === 1 ? (
                        <span className="rank-badge silver">2</span>
                      ) : idx === 2 ? (
                        <span className="rank-badge bronze">3</span>
                      ) : (
                        <span className="rank-num">#{idx + 1}</span>
                      )}

                      {/* Rank Delta Indicator */}
                      <span className={`rank-delta ${legend.delta.type}`}>
                        {legend.delta.type === 'up' && (
                          <>
                            <TrendingUp size={11} strokeWidth={3} />
                            <span>{legend.delta.val}</span>
                          </>
                        )}
                        {legend.delta.type === 'down' && (
                          <>
                            <TrendingDown size={11} strokeWidth={3} />
                            <span>{legend.delta.val}</span>
                          </>
                        )}
                        {legend.delta.type === 'same' && (
                          <Minus size={11} strokeWidth={3} />
                        )}
                      </span>
                    </div>
                  </div>

                  <div className="col-user">
                    <img
                      src={legend.avatar}
                      alt={legend.name}
                      className="row-avatar"
                      loading="lazy"
                    />
                    <div className="row-user-details">
                      <div className="row-name-line">
                        <span className="row-name">{legend.name}</span>
                        <span className="row-dept-chip">{legend.deptBadge}</span>
                      </div>
                      <div className="row-quote">{legend.quote}</div>
                    </div>
                  </div>

                  <div className="col-hours">
                    <div className="hours-val">
                      <Clock size={13} className="text-slate-400" />
                      <span>{legend.hours} hrs</span>
                    </div>
                    {/* Visual Capacity Bar */}
                    <div className="mini-progress-track">
                      <div
                        className="mini-progress-fill hours-fill"
                        style={{ width: `${Math.min(100, (legend.hours / 400) * 100)}%` }}
                      />
                    </div>
                  </div>

                  <div className="col-points">
                    <div className="points-val">
                      <Award size={14} className="text-amber-500" />
                      <strong>{legend.score}</strong>
                    </div>
                    {/* Visual Score Bar */}
                    <div className="mini-progress-track">
                      <div
                        className="mini-progress-fill score-fill"
                        style={{ width: `${Math.min(100, (legend.score / 1000) * 100)}%` }}
                      />
                    </div>
                  </div>
                </div>
              ))}

              {/* Verified Records from Faculty Database */}
              {VERIFIED_RECORDS.slice(0, 2).map((rec, i) => {
                const rankNum = ENRICHED_LEGENDS.length + i + 1;
                return (
                  <div key={`rec-${i}`} className="hof-table-row">
                    <div className="col-rank">
                      <div className="rank-wrapper">
                        <span className="rank-num">#{rankNum}</span>
                        <span className="rank-delta up">
                          <TrendingUp size={11} strokeWidth={3} />
                          <span>{i === 0 ? 3 : 1}</span>
                        </span>
                      </div>
                    </div>

                    <div className="col-user">
                      <div className="row-avatar-initials">
                        {rec.name
                          .split(' ')
                          .map((n) => n[0])
                          .join('')}
                      </div>
                      <div className="row-user-details">
                        <div className="row-name-line">
                          <span className="row-name">{rec.name}</span>
                          <span className="row-dept-chip">{rec.categoryOrg}</span>
                          <span
                            className="row-pillar-chip"
                            style={{
                              backgroundColor: `${rec.topPillarColor}15`,
                              color: rec.topPillarColor,
                              borderColor: `${rec.topPillarColor}35`
                            }}
                          >
                            {rec.topPillar}
                          </span>
                        </div>
                        <div className="row-quote">
                          {rec.categoryOrg} • {rec.initiatives} completed community initiatives
                        </div>
                      </div>
                    </div>

                    <div className="col-hours">
                      <div className="hours-val">
                        <Clock size={13} className="text-slate-400" />
                        <span>{rec.verifiedHours} hrs</span>
                      </div>
                      <div className="mini-progress-track">
                        <div
                          className="mini-progress-fill hours-fill"
                          style={{ width: `${Math.min(100, (rec.verifiedHours / 400) * 100)}%` }}
                        />
                      </div>
                    </div>

                    <div className="col-points">
                      <div className="points-val">
                        <Award size={14} className="text-blue-500" />
                        <strong>{rec.verifiedHours * 10}</strong>
                      </div>
                      <div className="mini-progress-track">
                        <div
                          className="mini-progress-fill score-fill"
                          style={{ width: `${Math.min(100, ((rec.verifiedHours * 10) / 1000) * 100)}%` }}
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
