import type { CSSProperties } from 'react';
import './NotUpdatedBox.css';

/**
 * A blank white box that says "Not Updated": stands in for content the JAAGO team has not published yet
 * (see src/lib/demoContent.ts). It takes the size of the slot it is placed in.
 */
export default function NotUpdatedBox({ label = 'Not Updated', hint, style, className = '' }: {
  label?: string;
  hint?: string;
  style?: CSSProperties;
  className?: string;
}) {
  return (
    <div className={`not-updated-box ${className}`} style={style} role="note" aria-label={`${label}${hint ? ` — ${hint}` : ''}`}>
      <span className="not-updated-box__icon" aria-hidden="true">!</span>
      <strong>{label}</strong>
      {hint && <small>{hint}</small>}
    </div>
  );
}
