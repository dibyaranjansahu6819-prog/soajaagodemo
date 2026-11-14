import type { HTMLAttributes, ReactNode } from 'react';
import './AuroraBackground.css';

interface AuroraBackgroundProps extends HTMLAttributes<HTMLDivElement> {
  children?: ReactNode;
  showRadialGradient?: boolean;
  /** 'light' (white gradient, inverted — the source's light mode) or 'dark'. */
  tone?: 'light' | 'dark';
}

/**
 * Aurora Background — Aceternity UI, ported from Tailwind to plain CSS for this project.
 * Fills its positioned parent; children render above the lights.
 */
export function AuroraBackground({ className = '', children, showRadialGradient = true, tone = 'light', ...props }: AuroraBackgroundProps) {
  return (
    <div className={`aurora-bg is-${tone} ${className}`} {...props}>
      <div className="aurora-bg__clip" aria-hidden="true">
        <div className={`aurora-bg__lights${showRadialGradient ? ' has-mask' : ''}`} />
      </div>
      {children}
    </div>
  );
}

export default AuroraBackground;
