'use client';
import { Trophy, Clock, Flag, UserRound } from 'lucide-react';
import PublicNavbar from '../components/landing/PublicNavbar';
import { useLegends } from '../lib/publicData';
import './LegendsPage.css';

export default function LegendsPage() {
  const { data: LEGENDS, loading } = useLegends();
  const cohort = LEGENDS[0]?.cohort;
  const totalHours = LEGENDS.reduce((s, l) => s + l.hours, 0);
  const totalMissions = LEGENDS.reduce((s, l) => s + l.missions, 0);

  return (
    <div className="legends-page">
      <PublicNavbar />
      <div className="lg-hero">
        <div className="container">
          <Trophy size={40} color="#fbbf24" />
          <h1>JAAGO Legends</h1>
          <p>Celebrating the changemakers from all walks of life.</p>
        </div>
      </div>

      <div className="container lg-content">
        <section className="lg-section">
          <h2 className="section-title">Legends of the Year{cohort ? ` ${cohort}` : ''}</h2>
          {!loading && LEGENDS.length === 0 && <p>The legends for this year will be announced soon.</p>}
          <div className="lg-grid">
            {LEGENDS.map(l => (
              <div key={l.id} className="card lg-card">
                {l.avatar ? (
                  <img src={l.avatar} alt={l.name} className="lg-avatar" />
                ) : (
                  <span className="lg-avatar lg-avatar-placeholder" aria-hidden="true"><UserRound size={48} /></span>
                )}
                <h3 className="lg-name">{l.name}</h3>
                <p className="lg-org">{l.org}</p>
                <div className="lg-stats">
                                    <div><Clock size={16} color="#2563eb" /><span>{l.hours}+</span><small>Hours</small></div>
                  <div><Flag size={16} color="#22c55e" /><span>{l.missions}</span><small>Missions</small></div>
                </div>
                <p className="lg-quote">{l.quote}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="lg-section">
          <h2 className="section-title">Total Impact by Legends</h2>
          <div className="lg-total">
            <div className="card lg-total-card"><span className="lg-total-num">{LEGENDS.length}</span><span>Legends honoured</span></div>
            <div className="card lg-total-card"><span className="lg-total-num">{totalHours.toLocaleString()}+</span><span>Total Hours</span></div>
            <div className="card lg-total-card"><span className="lg-total-num">{totalMissions}</span><span>Missions Completed</span></div>
          </div>
        </section>
      </div>
    </div>
  );
}
