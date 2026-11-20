'use client';
import { Link, useParams } from 'react-router-dom';
import { Calendar, MapPin, Phone, ChevronLeft, BookOpen, Users, School } from 'lucide-react';
import PublicNavbar from '../components/landing/PublicNavbar';
import { EVENTS, TODAY_TEACHING_LOG } from '../data/mockData';
import './EventDetailPage.css';

export default function EventDetailPage() {
  const { id } = useParams<{ id: string }>();
  const event = EVENTS.find(e => e.id === id);
  const relatedEvents = EVENTS.filter(e => e.id !== id).slice(0, 2);

  if (!event) {
    return (
      <div className="event-detail-page">
        <PublicNavbar />
        <div className="container" style={{ padding: '120px 24px', textAlign: 'center' }}>
          <h2>Event not found</h2>
          <Link to="/events" className="btn btn-primary" style={{ marginTop: 16 }}>← Back to Events</Link>
        </div>
      </div>
    );
  }

  const volPercent = event.volunteers ? Math.round((event.volunteers.current / event.volunteers.total) * 100) : 0;

  return (
    <div className="event-detail-page">
      <PublicNavbar />
      <div className="ed-hero-img" style={{ backgroundImage: `url(${event.image})` }}>
        <div className="ed-hero-overlay" />
      </div>
      <div className="container ed-content">
        <Link to="/events" className="ed-back"><ChevronLeft size={16} /> Back to Events</Link>
        <div className="ed-layout">
          <div className="card ed-main">
            <span className={`badge badge-${event.status.toLowerCase()}`}>{event.status === 'LIVE' ? '● LIVE NOW' : event.status}</span>
            <h1 className="ed-title">{event.title}</h1>
            <div className="ed-meta">
              <div className="ed-meta-item"><Calendar size={16} /> <span>{event.date} · {event.startTime}{event.endTime ? ` – ${event.endTime}` : ''}</span></div>
              <div className="ed-meta-item"><MapPin size={16} /> <span>{event.venue}</span></div>
              <div className="ed-meta-item"><Phone size={16} /> <span>{event.contact}</span></div>
            </div>
            <p className="ed-desc">{event.description}</p>

            {event.id === 'e0' && (
              <section className="ed-teach" aria-labelledby="ed-teach-title">
                <div className="ed-teach__head">
                  <h2 id="ed-teach-title">
                    <BookOpen size={18} /> What we taught today
                  </h2>
                  <span>
                    {TODAY_TEACHING_LOG.reduce((n, t) => n + t.children, 0)} children ·{' '}
                    {TODAY_TEACHING_LOG.reduce((n, t) => n + t.volunteers, 0)} volunteers
                  </span>
                </div>
                <ol className="ed-teach__list">
                  {TODAY_TEACHING_LOG.map((t) => (
                    <li key={t.id} className={`is-${t.status.toLowerCase()}`}>
                      <span className="ed-teach__time">{t.time}</span>
                      <div className="ed-teach__body">
                        <strong>
                          {t.subject} — {t.topic}
                        </strong>
                        <span>
                          <School size={13} /> {t.school}, {t.village}
                        </span>
                        <span>
                          <Users size={13} /> {t.volunteers} volunteers · {t.children} children
                        </span>
                      </div>
                      <span className="ed-teach__status">
                        {t.status === 'DONE' ? 'Done' : t.status === 'IN_PROGRESS' ? 'In class now' : 'Up next'}
                      </span>
                    </li>
                  ))}
                </ol>
              </section>
            )}
            {event.volunteers && (
              <div className="ed-volunteers">
                <span className="ed-vol-label">Volunteers: {event.volunteers.current} / {event.volunteers.total}</span>
                <div className="la-counter-bar"><div className="la-counter-fill" style={{ width: `${volPercent}%` }} /></div>
              </div>
            )}
            {event.status !== 'COMPLETED' ? (
              <button className="btn btn-primary btn-lg" style={{ marginTop: 20 }}>Register / Join Event →</button>
            ) : (
              <span className="badge badge-completed" style={{ marginTop: 20, fontSize: 14, padding: '6px 16px' }}>✓ Completed</span>
            )}
          </div>
          <aside className="ed-sidebar">
            <h3>Related Events</h3>
            {relatedEvents.map(r => (
              <Link key={r.id} to={`/events/${r.id}`} className="card ed-related">
                <img src={r.image} alt={r.title} />
                <div>
                  <strong>{r.title}</strong>
                  <span>{r.date}</span>
                </div>
              </Link>
            ))}
          </aside>
        </div>
      </div>
    </div>
  );
}
