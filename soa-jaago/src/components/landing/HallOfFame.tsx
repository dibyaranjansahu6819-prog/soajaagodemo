import { Link } from 'react-router-dom';
import { Trophy, UserRound } from 'lucide-react';
import MagicBento from '../ui/MagicBento';
import { useLegends } from '../../lib/publicData';
import './HallOfFame.css';

/** Portrait slots — fill `image` and `name` as photos of honoured people arrive. */
const HONOUR_SLOTS: { id: string; role: string; name: string; image?: string; accent: string }[] = [
  { id: 'h1', role: 'Founding Patron', name: 'To be announced', accent: '#245BC1' },
  { id: 'h2', role: 'Faculty Mentor', name: 'To be announced', accent: '#f59e0b' },
  { id: 'h3', role: 'Community Leader', name: 'To be announced', accent: '#16a34a' },
  { id: 'h4', role: 'Distinguished Guest', name: 'To be announced', accent: '#8b5cf6' }
];

const ACCENTS = ['#245BC1', '#f59e0b', '#16a34a', '#8b5cf6'];

export default function HallOfFame() {
  const { data: legends } = useLegends();
  // the first four of this year's legends; until some are published the empty slots stay
  const slots = legends.length
    ? legends.slice(0, 4).map((l, i) => ({ id: `l${l.id}`, role: l.org || 'JAAGO Legend', name: l.name, image: l.avatar, accent: ACCENTS[i % ACCENTS.length] }))
    : HONOUR_SLOTS;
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
              <p className="hof-subtitle">The people who shaped JAAGO • honoured each academic year</p>
            </div>
          </div>

          <div className="hof-header-right">
            <Link to="/legends" className="hof-view-all">
              Meet the JAAGO legends <span aria-hidden="true">→</span>
            </Link>
          </div>
        </header>

        {/* Honour wall card board with Magic Bento */}
        <div
          className="hof-card-board"
          onPointerMove={handleBoardPointerMove}
          onPointerLeave={handleBoardPointerLeave}
        >
          {/* Honour Wall — portrait slots for distinguished people (images added later) */}
          <div className="hof-honour-wall">
            <div className="hof-podium-label">HONOUR WALL</div>
            <MagicBento columns={4} rowHeight={260} gap={16} radius={18} className="hof-honour-grid">
              {slots.map((slot) => (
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
