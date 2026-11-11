import { Trophy, Star, Clock, Flag } from 'lucide-react';
import PublicNavbar from '../components/landing/PublicNavbar';
import { LEGENDS } from '../data/mockData';
import './LegendsPage.css';

export default function LegendsPage() {
  const totalScore = LEGENDS.reduce((s, l) => s + l.score, 0);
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
          <h2 className="section-title">Legends of the Year 2026–27</h2>
          <div className="lg-grid">
            {LEGENDS.map(l => (
              <div key={l.id} className="card lg-card">
                <img src={l.avatar} alt={l.name} className="lg-avatar" />
                <h3 className="lg-name">{l.name}</h3>
                <p className="lg-org">{l.org}</p>
                <div className="lg-stats">
                  <div><Star size={16} color="#fbbf24" /><span>{l.score}</span><small>Score</small></div>
                  <div><Clock size={16} color="#2563eb" /><span>{l.hours}+</span><small>Hours</small></div>
                  <div><Flag size={16} color="#22c55e" /><span>{l.missions}</span><small>Missions</small></div>
                </div>
                <p className="lg-quote">{l.quote}</p>
                <button className="btn btn-outline btn-sm" style={{ width: '100%' }}>View Full Profile →</button>
              </div>
            ))}
          </div>
        </section>

        <section className="lg-section">
          <h2 className="section-title">Total Impact by Legends</h2>
          <div className="lg-total">
            <div className="card lg-total-card"><span className="lg-total-num">{totalScore.toLocaleString()}</span><span>Combined Score</span></div>
            <div className="card lg-total-card"><span className="lg-total-num">{totalHours.toLocaleString()}+</span><span>Total Hours</span></div>
            <div className="card lg-total-card"><span className="lg-total-num">{totalMissions}</span><span>Missions Completed</span></div>
          </div>
        </section>
      </div>
    </div>
  );
}
