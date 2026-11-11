import { useCallback, useRef, useState } from 'react';
import './SubmissionGalleryCoverflow.css';

/**
 * JAAGO Submission Gallery — auto-rotating 3D ring.
 * `items` should contain: { id, category, title, image, alt?, href?, accent? }
 * The ring adapts its angular spacing and brightness timing to any item count.
 */
export default function SubmissionGalleryCoverflow({
  items = [],
  heading = 'Submission Gallery',
  subtitle = 'Moments of change. Real people. Real impact.',
  viewAllLabel = 'View Full Gallery',
  viewAllHref = '#gallery',
  onViewAll,
  onItemSelect,
  className = ''
}) {
  const [rotationOffset, setRotationOffset] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const touchStartX = useRef(null);

  const itemCount = items.length;
  const angleStep = itemCount ? 360 / itemCount : 0;
  const duration = 20;

  // Manual controls rotate the whole ring by one card position while its
  // continuous CSS rotation remains active.
  const rotateNext = useCallback(() => {
    if (!itemCount) return;
    setRotationOffset((current) => current - angleStep);
  }, [angleStep, itemCount]);

  const rotatePrevious = useCallback(() => {
    if (!itemCount) return;
    setRotationOffset((current) => current + angleStep);
  }, [angleStep, itemCount]);

  const handleKeyDown = (event) => {
    if (event.key === 'ArrowRight') {
      event.preventDefault();
      rotateNext();
    } else if (event.key === 'ArrowLeft') {
      event.preventDefault();
      rotatePrevious();
    }
  };

  const handleTouchStart = (event) => {
    touchStartX.current = event.touches[0]?.clientX ?? null;
  };

  const handleTouchEnd = (event) => {
    if (touchStartX.current === null) return;
    const endX = event.changedTouches[0]?.clientX ?? touchStartX.current;
    const delta = endX - touchStartX.current;
    if (Math.abs(delta) > 45) (delta < 0 ? rotateNext : rotatePrevious)();
    touchStartX.current = null;
  };

  if (!items.length) return null;

  return (
    <section className={`sg-coverflow ${className}`} aria-label={heading}>
      <div className="sg-coverflow__heading">
        <div>
          <h2>{heading}</h2>
          <p>{subtitle}</p>
        </div>
        {onViewAll ? (
          <button className="sg-coverflow__view-all" type="button" onClick={onViewAll}>
            {viewAllLabel} <span aria-hidden="true">→</span>
          </button>
        ) : (
          <a className="sg-coverflow__view-all" href={viewAllHref}>
            {viewAllLabel} <span aria-hidden="true">→</span>
          </a>
        )}
      </div>

      <div
        className={`sg-coverflow__stage${isPaused ? ' is-paused' : ''}`}
        tabIndex={0}
        role="region"
        aria-roledescription="carousel"
        aria-label={`${heading}. Automatically rotating 3D gallery. Use left and right arrow keys to rotate.`}
        onKeyDown={handleKeyDown}
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
      >
        <div
          className="sg-coverflow__rotation-control"
          style={{ transform: `rotateY(${rotationOffset}deg)` }}
        >
          <div className="sg-coverflow__ring">
            {items.map((item, index) => {
              const cardAngle = angleStep * index;
              const brightnessDelay = -(duration * index) / itemCount;

              return (
                <button
                  className="sg-coverflow__card"
                  key={item.id ?? `${item.title}-${index}`}
                  type="button"
                  style={{
                    '--sg-card-accent': item.accent || '#245fe5',
                    transform: `translate(-50%, -50%) rotateY(${cardAngle}deg) translateZ(var(--sg-ring-radius))`,
                    animationDelay: `${brightnessDelay}s`
                  }}
                  aria-label={`${item.category ? `${item.category}: ` : ''}${item.title}`}
                  onClick={() => onItemSelect?.(item, index)}
                >
                  <span className="sg-coverflow__image-fallback" aria-hidden="true" />
                  <img
                    className="sg-coverflow__image"
                    src={item.image}
                    alt={item.alt || ''}
                    draggable="false"
                    loading="lazy"
                    onError={(event) => { event.currentTarget.style.opacity = '0'; }}
                  />
                  {item.category && <span className="sg-coverflow__category">{item.category}</span>}
                  <span className="sg-coverflow__caption">{item.title}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      <div className="sg-coverflow__controls" aria-label="Gallery controls">
        <button
          type="button"
          onClick={rotatePrevious}
          aria-label="Rotate gallery to the previous submission"
          className="sg-coverflow__arrow"
        >
          <span aria-hidden="true">←</span>
        </button>
        <button
          type="button"
          onClick={() => setIsPaused((paused) => !paused)}
          aria-pressed={isPaused}
          aria-label={isPaused ? 'Resume automatic gallery rotation' : 'Pause automatic gallery rotation'}
          className="sg-coverflow__pause"
        >
          <span aria-hidden="true">{isPaused ? '▶' : 'Ⅱ'}</span>
          {isPaused ? 'Resume' : 'Pause'} rotation
        </button>
        <button
          type="button"
          onClick={rotateNext}
          aria-label="Rotate gallery to the next submission"
          className="sg-coverflow__arrow"
        >
          <span aria-hidden="true">→</span>
        </button>
      </div>
      <p className="sg-coverflow__hint">Auto-rotating gallery · Hover or focus to pause</p>
    </section>
  );
}
