import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Calendar, MapPin } from 'lucide-react';
import PublicNavbar from '../components/landing/PublicNavbar';
import { EVENTS } from '../data/mockData';
import './EventsPage.css';

const TABS = ['All', 'Upcoming', 'Current (Live)', 'Past'];
const STATUS_MAP: Record<string, string> = { 'All': '', 'Upcoming': 'UPCOMING', 'Current (Live)': 'LIVE', 'Past': 'COMPLETED' };

export default function EventsPage() {
  const [tab, setTab] = useState('All');
  const filtered = tab === 'All' ? EVENTS : EVENTS.filter(e => e.status === STATUS_MAP[tab]);

  return (
    <div className="events-page">
      <PublicNavbar />
      <div className="ev-hero">
        <div className="container">
          <h1>Events & Activities</h1>
          <p>Discover what's happening in the JAAGO community.</p>
        </div>
      </div>
      <div className="container ev-content">
        <div className="ev-tabs">
          {TABS.map(t => (
            <button key={t} className={`ev-tab${tab === t ? ' active' : ''}`} onClick={() => setTab(t)}>{t}</button>
          ))}
        </div>
        <div className="ev-grid">
          {filtered.map(e => (
            <div key={e.id} className="card ev-card">
              <div className="ev-card-img-wrap">
                <img src={e.image} alt={e.title} className="ev-card-img" />
                <span className={`badge badge-${e.status.toLowerCase()} ev-card-badge`}>{e.status === 'LIVE' ? '● LIVE' : e.status}</span>
              </div>
              <div className="ev-card-body">
                <h3>{e.title}</h3>
                <div className="ev-card-meta">
                  <span><Calendar size={13} /> {e.date}</span>
                  <span><MapPin size={13} /> {e.venue}</span>
                </div>
                <span className="badge badge-upcoming">{e.category}</span>
                <Link to={`/events/${e.id}`} className="btn btn-primary btn-sm" style={{ marginTop: 12, width: '100%' }}>{e.actionLabel} →</Link>
              </div>
            </div>
          ))}
        </div>
        {filtered.length === 0 && <p style={{ textAlign: 'center', color: '#94a3b8', padding: 40 }}>No events found for this filter.</p>}
      </div>
    </div>
  );
}
