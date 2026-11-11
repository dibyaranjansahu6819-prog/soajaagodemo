import React, { useId } from "react";
import "./JaagoRadialProgress.css";

export type JaagoRadialProgressProps = {
  score: number;
  maxScore?: number;
  size?: number;
  label?: string;
  className?: string;
};

export default function JaagoRadialProgress({
  score,
  maxScore = 500,
  size = 240,
  label = "JAAGO Score",
  className = "",
}: JaagoRadialProgressProps) {
  const rawId = useId();
  const gradientId = `jaago-radial-gradient-${rawId.replace(/:/g, "")}`;
  const safeMax = Number.isFinite(maxScore) ? Math.max(0, maxScore) : 0;
  const safeScore = Number.isFinite(score)
    ? Math.min(Math.max(0, score), safeMax)
    : 0;
  const percentage = safeMax > 0 ? Math.round((safeScore / safeMax) * 100) : 0;

  const count = 48;
  const activeCount = Math.round((percentage / 100) * count);
  const point = (radius: number, degrees: number) => {
    const angle = (degrees * Math.PI) / 180;
    return { x: 100 + radius * Math.cos(angle), y: 100 + radius * Math.sin(angle) };
  };

  return (
    <div
      className={`jaago-radial ${className}`.trim()}
      style={{ "--jaago-radial-size": `${size}px` } as React.CSSProperties}
      role="img"
      aria-label={`${label}: ${safeScore} out of ${safeMax}, ${percentage}%`}
    >
      <svg className="jaago-radial__svg" viewBox="0 0 200 200" aria-hidden="true">
        <defs>
          <linearGradient id={gradientId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#0878f9" />
            <stop offset="52%" stopColor="#13baf2" />
            <stop offset="100%" stopColor="#31e4e9" />
          </linearGradient>
        </defs>

        <circle className="jaago-radial__halo" cx="100" cy="100" r="96" />
        <circle className="jaago-radial__outer-track" cx="100" cy="100" r="94" />
        <circle className="jaago-radial__inner-track" cx="100" cy="100" r="64" />

        {Array.from({ length: count }, (_, i) => {
          // Start at 12 o'clock and fill clockwise.
          const angle = -90 + (i * 360) / count;
          const start = point(69, angle);
          const end = point(91, angle);
          const active = i < activeCount;

          return (
            <line
              key={i}
              x1={start.x}
              y1={start.y}
              x2={end.x}
              y2={end.y}
              className={active ? "jaago-radial__segment jaago-radial__segment--active" : "jaago-radial__segment"}
              stroke={active ? `url(#${gradientId})` : "#dce5ec"}
            />
          );
        })}
      </svg>

      <div className="jaago-radial__center">
        <strong className="jaago-radial__score">{safeScore}</strong>
        <span className="jaago-radial__maximum">/ {safeMax}</span>
      </div>
    </div>
  );
}
