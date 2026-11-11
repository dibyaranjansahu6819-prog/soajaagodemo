"use client";

import Link from "next/link";
import { type CSSProperties } from "react";
import "./JaagoSOSBendingMarquee.css";

type JaagoSOSBendingMarqueeProps = {
  /** Show only while a real JAAGO SOS incident is active. */
  active: boolean;
  /** Admin-published announcement text from the existing SOS data. */
  message: string;
  /** Existing SOS route/details URL from the application. */
  href?: string;
};

export default function JaagoSOSBendingMarquee({
  active,
  message,
  href = "/sos",
}: JaagoSOSBendingMarqueeProps) {
  const cleanMessage = message?.trim();
  if (!active || !cleanMessage) return null;

  const marqueeStyle = {
    "--jaago-sos-duration": `${Math.min(42, Math.max(16, (cleanMessage.length + 18) * 0.42))}s`,
  } as CSSProperties;

  const announcement = (
    <>
      <span className="jaago-sos-bending-marquee__phrase">JAAGO SOS</span>
      <span className="jaago-sos-bending-marquee__spark" aria-hidden="true">✳</span>
      <span className="jaago-sos-bending-marquee__phrase">{cleanMessage}</span>
      <span className="jaago-sos-bending-marquee__spark" aria-hidden="true">✳</span>
      <span className="jaago-sos-bending-marquee__phrase">View SOS details</span>
      <span className="jaago-sos-bending-marquee__spark" aria-hidden="true">✳</span>
    </>
  );

  return (
    <Link
      href={href}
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
        </span>
      </span>
    </Link>
  );
}
