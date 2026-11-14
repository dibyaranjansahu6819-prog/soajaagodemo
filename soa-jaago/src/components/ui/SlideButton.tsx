import type { ButtonHTMLAttributes, ReactNode } from 'react';
import './SlideButton.css';

/**
 * Split button: a lighter icon segment on the left and a label on the right.
 * On hover the icon segment slides across the whole button, the label fades out
 * and the icon settles in the centre.
 */
export interface SlideButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  icon: ReactNode;
  children: ReactNode;
  /** `ink` = near-black (default), `navy` = dark blue, `light` = white (for dark photos). */
  tone?: 'ink' | 'navy' | 'light' | 'royal';
  /** Adds a periodic light sweep across the button. */
  shine?: boolean;
}

export default function SlideButton({ icon, children, tone = 'ink', shine = false, className = '', type = 'button', ...rest }: SlideButtonProps) {
  return (
    <button type={type} className={`sbtn is-${tone}${shine ? ' has-shine' : ''} ${className}`.trim()} {...rest}>
      <span className="sbtn__icon" aria-hidden="true">
        {icon}
      </span>
      <span className="sbtn__label">{children}</span>
    </button>
  );
}
