import { useCallback } from 'react';
import './MagicBento.css';

/**
 * JAAGO-ready MagicBento grid.
 * API mirrors the requested React Bits configuration while keeping the section
 * independent of a CSS framework. Pointer spotlight, edge glow and click waves
 * are implemented on the card grid itself.
 */
export function MagicBentoCard({
  eyebrow,
  title,
  metric,
  description,
  icon = '✦',
  accent = '#245BC1',
  className = '',
  onClick,
  children
}) {
  const clickable = typeof onClick === 'function';
  return (
    <article
      className={`magic-bento-card ${clickable ? 'is-clickable' : ''} ${className}`.trim()}
      style={{ '--card-accent': accent }}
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
      <div className="magic-bento-card__topline">
        <span className="magic-bento-card__eyebrow">{eyebrow}</span>
        <span className="magic-bento-card__icon" aria-hidden="true">{icon}</span>
      </div>
      <div className="magic-bento-card__content">
        <h3>{title}</h3>
        {metric && <div className="magic-bento-card__metric">{metric}</div>}
        {description && <p>{description}</p>}
        {children}
      </div>
      <span className="magic-bento-card__corner" aria-hidden="true">↗</span>
    </article>
  );
}

export default function MagicBento({
  children,
  columns = 4,
  rowHeight = 200,
  gap = 12,
  radius = 20,
  enableBorderGlow = true,
  enableSpotlight = true,
  spotlightRadius = 300,
  clickEffect = true,
  theme = 'light',
  className = ''
}) {
  const handlePointerMove = useCallback((event) => {
    if (!enableBorderGlow && !enableSpotlight) return;
    if (event.pointerType === 'touch') return;
    const card = event.target.closest?.('.magic-bento-card');
    if (!card) return;
    const rect = card.getBoundingClientRect();
    const x = event.clientX - rect.left;
    const y = event.clientY - rect.top;
    card.style.setProperty('--pointer-x', `${x}px`);
    card.style.setProperty('--pointer-y', `${y}px`);
    card.style.setProperty('--spotlight-radius', `${spotlightRadius}px`);
    card.dataset.pointerActive = 'true';
  }, [enableBorderGlow, enableSpotlight, spotlightRadius]);

  const handlePointerLeave = useCallback((event) => {
    const cards = event.currentTarget.querySelectorAll('.magic-bento-card');
    cards.forEach((card) => { delete card.dataset.pointerActive; });
  }, []);

  const handleClickCapture = useCallback((event) => {
    if (!clickEffect) return;
    const card = event.target.closest?.('.magic-bento-card');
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
        '--mb-spotlight-radius': `${spotlightRadius}px`,
        '--mb-border-glow-opacity': enableBorderGlow ? 0.82 : 0,
        '--mb-spotlight-opacity': enableSpotlight ? 0.9 : 0
      }}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      onClickCapture={handleClickCapture}
    >
      {children}
    </div>
  );
}

MagicBento.Card = MagicBentoCard;
