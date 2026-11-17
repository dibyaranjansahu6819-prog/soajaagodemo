import { useCallback, useRef } from 'react';
import type { ReactNode, KeyboardEvent, MouseEvent } from 'react';
import { ArrowUpRight, Sparkles } from 'lucide-react';
import { applyTilt, resetTilt } from '../../lib/tilt';
import './MagicBento.css';

export interface MagicBentoCardProps {
  eyebrow?: string;
  title: string;
  metric?: string;
  description?: string;
  icon?: ReactNode;
  accent?: string;
  className?: string;
  onClick?: (event?: MouseEvent<HTMLElement> | KeyboardEvent<HTMLElement>) => void;
  children?: ReactNode;
}

export function MagicBentoCard({
  eyebrow,
  title,
  metric,
  description,
  icon = <Sparkles size={20} strokeWidth={2.2} />,
  accent = '#245BC1',
  className = '',
  onClick,
  children
}: MagicBentoCardProps) {
  const clickable = typeof onClick === 'function';

  return (
    <article
      className={`magic-bento-card ${clickable ? 'is-clickable' : ''} ${className}`.trim()}
      style={{ '--card-accent': accent } as React.CSSProperties}
      onClick={onClick}
      role={clickable ? 'button' : undefined}
      tabIndex={clickable ? 0 : undefined}
      onKeyDown={clickable ? (event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          onClick(event);
        }
      } : undefined}
    >
      <span className="magic-bento-card__aura" aria-hidden="true" />
      <span className="magic-bento-card__glare" aria-hidden="true" />
      <div className="magic-bento-card__topline">
        {eyebrow && <span className="magic-bento-card__eyebrow">{eyebrow}</span>}
        <span className="magic-bento-card__icon" aria-hidden="true">{icon}</span>
      </div>
      <div className="magic-bento-card__content">
        <h3>{title}</h3>
        {metric && <div className="magic-bento-card__metric">{metric}</div>}
        {description && <p>{description}</p>}
        {children}
      </div>
      {clickable && (
        <span className="magic-bento-card__corner" aria-hidden="true">
          <ArrowUpRight size={16} strokeWidth={2.4} />
        </span>
      )}
    </article>
  );
}

export interface MagicBentoItem {
  id: string | number;
  title: string;
  description: string;
  icon?: ReactNode;
  badge?: string;
  stat?: string;
  statLabel?: string;
  colSpan?: number;
  onClick?: () => void;
}

export interface MagicBentoProps {
  children?: ReactNode;
  items?: MagicBentoItem[];
  columns?: number;
  rowHeight?: number;
  gap?: number;
  radius?: number;
  enableBorderGlow?: boolean;
  enableSpotlight?: boolean;
  spotlightRadius?: number;
  clickEffect?: boolean;
  theme?: 'light' | 'dark';
  className?: string;
  /** maximum tilt in degrees at the card edges (big cards look better with less) */
  tiltDeg?: number;
}

export default function MagicBento({
  children,
  items,
  columns = 4,
  rowHeight = 200,
  gap = 12,
  radius = 20,
  enableBorderGlow = true,
  enableSpotlight = true,
  spotlightRadius = 300,
  clickEffect = true,
  theme = 'light',
  className = '',
  tiltDeg = 9
}: MagicBentoProps) {
  const lastCard = useRef<HTMLElement | null>(null);

  const handlePointerMove = useCallback((event: React.PointerEvent<HTMLDivElement>) => {
    if (!enableBorderGlow && !enableSpotlight) return;
    if (event.pointerType === 'touch') return;
    const card = (event.target as HTMLElement).closest?.('.magic-bento-card') as HTMLElement | null;
    if (lastCard.current && lastCard.current !== card) {
      resetTilt(lastCard.current);
      delete lastCard.current.dataset.pointerActive;
    }
    lastCard.current = card;
    if (!card) return;
    applyTilt(card, event.clientX, event.clientY, tiltDeg);
    const rect = card.getBoundingClientRect();
    const x = event.clientX - rect.left;
    const y = event.clientY - rect.top;
    card.style.setProperty('--pointer-x', `${x}px`);
    card.style.setProperty('--pointer-y', `${y}px`);
    card.style.setProperty('--spotlight-radius', `${spotlightRadius}px`);
    card.dataset.pointerActive = 'true';
  }, [enableBorderGlow, enableSpotlight, spotlightRadius, tiltDeg]);

  const handlePointerLeave = useCallback((event: React.PointerEvent<HTMLDivElement>) => {
    const cards = event.currentTarget.querySelectorAll('.magic-bento-card');
    cards.forEach((card) => {
      delete (card as HTMLElement).dataset.pointerActive;
      resetTilt(card as HTMLElement);
    });
    lastCard.current = null;
  }, []);

  const handleClickCapture = useCallback((event: React.MouseEvent<HTMLDivElement>) => {
    if (!clickEffect) return;
    const card = (event.target as HTMLElement).closest?.('.magic-bento-card') as HTMLElement | null;
    if (!card) return;
    const rect = card.getBoundingClientRect();
    const wave = document.createElement('span');
    wave.className = 'magic-bento-card__wave';
    wave.style.left = `${event.clientX - rect.left}px`;
    wave.style.top = `${event.clientY - rect.top}px`;
    card.appendChild(wave);
    wave.addEventListener('animationend', () => wave.remove(), { once: true });
  }, [clickEffect]);

  return (
    <div
      className={`magic-bento magic-bento--${theme} ${className}`.trim()}
      style={{
        '--mb-columns': columns,
        '--mb-row-height': `${rowHeight}px`,
        '--mb-gap': `${gap}px`,
        '--mb-radius': `${radius}px`,
        '--mb-spotlight-radius': `${spotlightRadius}px`
      } as React.CSSProperties}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      onClickCapture={handleClickCapture}
    >
      {children ? children : items?.map((item) => (
        <MagicBentoCard
          key={item.id}
          eyebrow={item.badge}
          title={item.title}
          description={item.description}
          icon={item.icon}
          metric={item.stat}
          onClick={item.onClick}
        />
      ))}
    </div>
  );
}
