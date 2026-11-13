import { Link, useNavigate } from 'react-router-dom';
import { GraduationCap, Sprout, HeartPulse, House, Users } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { MISSIONS } from '../../data/mockData';
import { TravelCard } from '../ui/card-7';
import useWobbleCardEnter from '../../hooks/useWobbleCardEnter';
import { applyTilt, resetTilt } from '../../lib/tilt';
import './ActiveMissions.css';

const PILLAR_STYLE: Record<string, { color: string; icon: LucideIcon }> = {
  Education: { color: '#2563eb', icon: GraduationCap },
  Environment: { color: '#22c55e', icon: Sprout },
  Health: { color: '#ef4444', icon: HeartPulse },
  'Village Development': { color: '#8b5cf6', icon: House },
};

export default function ActiveMissions() {
  const navigate = useNavigate();
  const wobbleRef = useWobbleCardEnter({ selector: '.missions-sec__card' });

  return (
    <section className="missions-sec" ref={wobbleRef} id="missions">
      <div className="container">
        <div className="section-header">
          <div>
            <h2 className="section-title" data-word-slide>Active Missions</h2>
            <p className="section-subtitle">Be the change. Hover a mission to see how close it is to its goal.</p>
          </div>
          <Link to="/events" className="section-link">
            View all missions →
          </Link>
        </div>

        <div className="missions-sec__grid">
          {MISSIONS.map((m) => {
            const style = PILLAR_STYLE[m.pillar] ?? { color: '#2563eb', icon: Users };
            const Icon = style.icon;
            const pct = Math.round((m.volunteers.current / m.volunteers.total) * 100);
            return (
              <div
                key={m.id}
                className="missions-sec__tilt"
                onPointerMove={(e) => {
                  if (e.pointerType === 'touch') return;
                  applyTilt(e.currentTarget, e.clientX, e.clientY, 8);
                  e.currentTarget.dataset.tilting = 'true';
                }}
                onPointerLeave={(e) => {
                  resetTilt(e.currentTarget);
                  delete e.currentTarget.dataset.tilting;
                }}
              >
              <span className="missions-sec__glare" aria-hidden="true" />
              <TravelCard
                className="missions-sec__card"
                accent={style.color}
                imageUrl={m.image}
                imageAlt={m.title}
                logo={<Icon size={22} />}
                badge={
                  <span className="missions-sec__pills">
                    <span className="missions-sec__pillar" style={{ background: style.color }}>
                      {m.pillar}
                    </span>
                    <span className="missions-sec__status">● {m.status}</span>
                  </span>
                }
                title={m.title}
                location={`${m.location} · ${m.startDate} – ${m.endDate}`}
                overview={m.description}
                currency=""
                price={m.volunteers.current}
                pricePeriod={`/ ${m.volunteers.total} volunteers · +${m.score} pts`}
                progress={pct}
                ctaLabel={pct >= 100 ? 'Waitlist' : 'Join Mission'}
                onBookNow={() => navigate(`/events/${m.id}`)}
                aria-label={`${m.title} — ${m.pillar} mission`}
              />
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
