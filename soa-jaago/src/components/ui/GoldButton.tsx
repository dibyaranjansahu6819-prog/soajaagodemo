// Gold sweep button — based on Uiverse.io by vinodjangid07 (".Btn").
// The source puts the label in ::before; here it is a real <span> so it is readable and translatable.
import { Link } from 'react-router-dom';
import type { ReactNode } from 'react';
import './GoldButton.css';

type Props = {
  children: ReactNode;
  icon?: ReactNode;
  /** internal route → renders a router <Link> */
  to?: string;
  onClick?: () => void;
  className?: string;
};

export default function GoldButton({ children, icon, to, onClick, className = '' }: Props) {
  const inner = (
    <span className="gold-btn__face">
      {icon}
      <span>{children}</span>
    </span>
  );
  return to ? (
    <Link to={to} className={`gold-btn ${className}`}>
      {inner}
    </Link>
  ) : (
    <button type="button" className={`gold-btn ${className}`} onClick={onClick}>
      {inner}
    </button>
  );
}
