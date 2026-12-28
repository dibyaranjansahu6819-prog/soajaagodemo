import { Fragment } from 'react';
import type { CSSProperties, ReactNode } from 'react';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useEvents, useSOS } from '../../lib/publicData';
import { useSession } from '../../member/memberAuth';
import { apiPost, errorMessage } from '../../lib/api';
import { clearApiCache } from '../../lib/useApi';
import './SOSMarquee.css';

/**
 * The bending ribbon below the navbar.
 *  • SOS active → red emergency alert (admin → JAAGO SOS Control).
 *  • No SOS (most weeks) → the same ribbon in the same colours, tagged "ACTIVITIES": what is live / coming up
 *    (or a standing invitation) and "Join now", so the strip never disappears or goes stale.
 */
export default function SOSMarquee() {
  const { data: events } = useEvents();
  const { data: sos, reload } = useSOS();
  const navigate = useNavigate();
  const session = useSession();
  const [answer, setAnswer] = useState('');
  const cleanMessage = sos?.message?.trim();
  const isSOS = Boolean(sos?.active && cleanMessage);

  // "Respond to SOS": a signed-in member confirms they can help (once per alert); everyone else is sent to sign in
  const respond = async (e: React.MouseEvent) => {
    if (!isSOS || !sos?.id) return;
    e.preventDefault();
    if (session.status !== 'in') return navigate('/login');
    try {
      await apiPost(`sos/${sos.id}/respond/`);
      clearApiCache('public/sos');
      reload();
      setAnswer('Thank you — your readiness is recorded.');
    } catch (err) {
      setAnswer(errorMessage(err));
    }
    window.setTimeout(() => setAnswer(''), 5000);
  };

  let announcement: ReactNode;
  let label: string;
  let textLength: number;

  if (isSOS) {
    label = `JAAGO SOS: ${cleanMessage}. Open emergency details.`;
    textLength = cleanMessage!.length + 18;
    announcement = (
      <>
        <span className="jaago-sos-bending-marquee__tag">JAAGO SOS</span>
        <span className="jaago-sos-bending-marquee__spark" aria-hidden="true">✳</span>
        <span className="jaago-sos-bending-marquee__phrase">{cleanMessage}</span>
        <span className="jaago-sos-bending-marquee__spark" aria-hidden="true">✳</span>
        <span className="jaago-sos-bending-marquee__action">{answer || (sos?.respondedCount ? `Respond to SOS → · ${sos.respondedCount} ready` : 'Respond to SOS →')}</span>
        <span className="jaago-sos-bending-marquee__spark" aria-hidden="true">✳</span>
      </>
    );
  } else {
    // No SOS: the very same strip (black band, red tag and sparks, white text, blue link), announcing activities
    // instead of an emergency: what is live or coming up, or a standing invitation, and "Join now".
    const live = events.filter((e) => e.status === 'LIVE');
    const next = events.filter((e) => e.status === 'UPCOMING').slice(0, 3);
    const items = [
      ...live.map((e) => ({ id: e.id, text: `Live now: ${e.title} · ${e.venue}` })),
      ...next.map((e) => ({ id: e.id, text: `Up next: ${e.title} · ${e.date}` })),
    ];
    const title = 'Volunteer with JAAGO: blood drives, teaching and clean-ups across Bhubaneswar';
    label = items.length
      ? `JAAGO activities: ${items.map((i) => i.text).join('; ')}. Join now.`
      : `JAAGO activities: ${title}. Join now.`;
    textLength = items.length ? items.reduce((n, i) => n + i.text.length + 6, 24) : title.length + 24;
    announcement = (
      <>
        <span className="jaago-sos-bending-marquee__tag">ACTIVITIES</span>
        <span className="jaago-sos-bending-marquee__spark" aria-hidden="true">✳</span>
        {items.length ? (
          items.map((i) => (
            <Fragment key={i.id}>
              <span className="jaago-sos-bending-marquee__phrase">{i.text}</span>
              <span className="jaago-sos-bending-marquee__spark" aria-hidden="true">✳</span>
            </Fragment>
          ))
        ) : (
          <>
            <span className="jaago-sos-bending-marquee__phrase">{title}</span>
            <span className="jaago-sos-bending-marquee__spark" aria-hidden="true">✳</span>
          </>
        )}
        <span className="jaago-sos-bending-marquee__action">Join now →</span>
        <span className="jaago-sos-bending-marquee__spark" aria-hidden="true">✳</span>
      </>
    );
  }

  const durationSec = Math.min(isSOS ? 42 : 60, Math.max(16, textLength * 0.42));
  const marqueeStyle = { '--jaago-sos-duration': `${durationSec}s` } as CSSProperties;

  return (
    <Link to="/events" onClick={respond} className={`jaago-sos-bending-marquee${isSOS ? '' : ' is-activities'}`} aria-label={label}>
      <svg className="jaago-sos-bending-marquee__ribbon" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true" focusable="false">
        {/* Flat, steady centre; left and right ends slope in opposite directions. */}
        <path d="M 0 0 L 36 15 L 64 15 L 100 0 L 100 100 L 64 85 L 36 85 L 0 100 Z" fill="currentColor" />
      </svg>

      <span className="jaago-sos-bending-marquee__viewport" aria-hidden="true">
        <span className="jaago-sos-bending-marquee__track" style={marqueeStyle}>
          <span className="jaago-sos-bending-marquee__copy">{announcement}</span>
          <span className="jaago-sos-bending-marquee__copy">{announcement}</span>
          <span className="jaago-sos-bending-marquee__copy">{announcement}</span>
        </span>
      </span>
    </Link>
  );
}
