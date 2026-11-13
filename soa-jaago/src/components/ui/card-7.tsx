import * as React from 'react';
import { ArrowRight } from 'lucide-react';
import { cn } from '../../lib/utils';
import SlideButton from './SlideButton';
import './card-7.css';

/**
 * TravelCard (card-7) — image card whose details slide up on hover to reveal
 * a stat + CTA. Ported from the 21st.dev / shadcn "card-7" (Tailwind) to plain
 * CSS so it fits this project (Vite + React + modular CSS, no Tailwind).
 *
 * Extra props vs. the original: `badge`, `currency`, `ctaLabel`, `progress`.
 * The original API (imageUrl, imageAlt, logo, title, location, overview,
 * price, pricePeriod, onBookNow) is unchanged.
 */
export interface TravelCardProps extends React.HTMLAttributes<HTMLDivElement> {
  imageUrl: string;
  imageAlt: string;
  logo?: React.ReactNode;
  /** Optional element pinned to the top-right corner (e.g. a status pill). */
  badge?: React.ReactNode;
  title: string;
  location: string;
  overview: string;
  price: number | string;
  pricePeriod: string;
  /** Prefix for price; pass '' for non-currency stats. Default '$'. */
  currency?: string;
  /** CTA text. Default 'Book Now'. */
  ctaLabel?: string;
  /** Optional 0–100 progress bar shown in the revealed footer. */
  progress?: number;
  /** Accent used for the progress bar and CTA hover glow. */
  accent?: string;
  onBookNow: () => void;
}

const TravelCard = React.forwardRef<HTMLDivElement, TravelCardProps>(
  (
    {
      className,
      imageUrl,
      imageAlt,
      logo,
      badge,
      title,
      location,
      overview,
      price,
      pricePeriod,
      currency = '$',
      ctaLabel = 'Book Now',
      progress,
      accent = '#2563eb',
      onBookNow,
      style,
      ...props
    },
    ref
  ) => {
    return (
      <div
        ref={ref}
        className={cn('travel-card', className)}
        style={{ '--tc-accent': accent, ...style } as React.CSSProperties}
        {...props}
      >
        {/* Background image — zooms on hover */}
        <img src={imageUrl} alt={imageAlt} className="travel-card__img" loading="lazy" />

        {/* Gradient overlay for text readability */}
        <div className="travel-card__shade" aria-hidden="true" />

        <div className="travel-card__content">
          {/* Top: logo + optional badge */}
          <div className="travel-card__top">
            {logo && <div className="travel-card__logo">{logo}</div>}
            {badge && <div className="travel-card__badge">{badge}</div>}
          </div>

          {/* Middle: details (slide up on hover) */}
          <div className="travel-card__details">
            <div>
              <h3 className="travel-card__title">{title}</h3>
              <p className="travel-card__location">{location}</p>
            </div>
            <div>
              <h4 className="travel-card__overview-label">OVERVIEW</h4>
              <p className="travel-card__overview">{overview}</p>
            </div>
          </div>

          {/* Bottom: stat + CTA (revealed on hover / focus; always visible on touch) */}
          <div className="travel-card__reveal">
            {typeof progress === 'number' && (
              <div className="travel-card__progress" aria-hidden="true">
                <span style={{ width: `${Math.max(0, Math.min(100, progress))}%` }} />
              </div>
            )}
            <div className="travel-card__reveal-row">
              <div>
                <span className="travel-card__price">
                  {currency}
                  {price}
                </span>
                <span className="travel-card__period"> {pricePeriod}</span>
              </div>
              <SlideButton tone="light" onClick={onBookNow} className="travel-card__cta" icon={<ArrowRight size={18} />}>
                {ctaLabel}
              </SlideButton>
            </div>
          </div>
        </div>
      </div>
    );
  }
);
TravelCard.displayName = 'TravelCard';

export { TravelCard };
