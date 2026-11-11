import type { CSSProperties } from 'react';
import { Link } from 'react-router-dom';
import { useApp } from '../../context/AppContext';
import './SOSMarquee.css';

export default function SOSMarquee() {
  const { sos } = useApp();

  const cleanMessage = sos.message?.trim();
  if (!sos.active || !cleanMessage) return null;

  const durationSec = Math.min(42, Math.max(16, (cleanMessage.length + 18) * 0.42));
  const marqueeStyle = {
    '--jaago-sos-duration': `${durationSec}s`
  } as CSSProperties;

  const announcement = (
    <>
      <span className="jaago-sos-bending-marquee__tag">JAAGO SOS</span>
      <span className="jaago-sos-bending-marquee__spark" aria-hidden="true">✳</span>
      <span className="jaago-sos-bending-marquee__phrase">{cleanMessage}</span>
      <span className="jaago-sos-bending-marquee__spark" aria-hidden="true">✳</span>
      <span className="jaago-sos-bending-marquee__action">Respond to SOS →</span>
      <span className="jaago-sos-bending-marquee__spark" aria-hidden="true">✳</span>
    </>
  );

  return (
    <Link
      to="/events"
      className="jaago-sos-bending-marquee"
      aria-label={`JAAGO SOS: ${cleanMessage}. Open emergency details.`}
    >
      <svg
        className="jaago-sos-bending-marquee__ribbon"
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        aria-hidden="true"
        focusable="false"
      >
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
