import { Fragment } from 'react';
import type { CSSProperties, ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { useApp } from '../../context/AppContext';
import './SOSMarquee.css';

/**
 * The bending ribbon below the navbar.
 *  • SOS active → red emergency alert (admin → JAAGO SOS Control).
 *  • No SOS (most weeks) → the same ribbon stays alive as a calm "JAAGO NOW" ticker
 *    with what is live / coming up, so the strip never disappears or goes stale.
 */
export default function SOSMarquee() {
  const { sos, events } = useApp();
  const cleanMessage = sos.message?.trim();
  const isSOS = Boolean(sos.active && cleanMessage);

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
        <span className="jaago-sos-bending-marquee__action">Respond to SOS →</span>
        <span className="jaago-sos-bending-marquee__spark" aria-hidden="true">✳</span>
      </>
    );
  } else {
    const live = events.filter((e) => e.status === 'LIVE');
    const next = events.filter((e) => e.status === 'UPCOMING').slice(0, 3);
    const items = [
      ...live.map((e) => ({ id: e.id, kind: 'Live now', text: `${e.title} · ${e.venue}` })),
      ...next.map((e) => ({ id: e.id, kind: 'Up next', text: `${e.title} · ${e.date}` })),
    ];
    label = items.length ? `JAAGO now: ${items.map((i) => `${i.kind} — ${i.text}`).join('; ')}. Open events.` : 'Awaken. Act. Uplift. Join a JAAGO mission.';
    textLength = items.reduce((n, i) => n + i.text.length + 12, 24);
    announcement = (
      <>
        <span className="jaago-sos-bending-marquee__tag">JAAGO NOW</span>
        <span className="jaago-sos-bending-marquee__spark" aria-hidden="true">✦</span>
        {items.length ? (
          items.map((i) => (
            <Fragment key={i.id}>
              <span className="jaago-sos-bending-marquee__kind">{i.kind}</span>
              <span className="jaago-sos-bending-marquee__phrase">{i.text}</span>
              <span className="jaago-sos-bending-marquee__spark" aria-hidden="true">✦</span>
            </Fragment>
          ))
        ) : (
          <>
            <span className="jaago-sos-bending-marquee__phrase">Awaken. Act. Uplift.</span>
            <span className="jaago-sos-bending-marquee__spark" aria-hidden="true">✦</span>
          </>
        )}
        <span className="jaago-sos-bending-marquee__action">{items.length ? 'See all events →' : 'Join a mission →'}</span>
        <span className="jaago-sos-bending-marquee__spark" aria-hidden="true">✦</span>
      </>
    );
  }

  const durationSec = Math.min(isSOS ? 42 : 60, Math.max(16, textLength * 0.42));
  const marqueeStyle = { '--jaago-sos-duration': `${durationSec}s` } as CSSProperties;

  return (
    <Link to="/events" className={`jaago-sos-bending-marquee${isSOS ? '' : ' is-calm'}`} aria-label={label}>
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
