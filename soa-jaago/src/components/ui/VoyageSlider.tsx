import React, { useRef, useEffect, useCallback } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import './VoyageSlider.css';

export interface VoyageSlideItem {
  id: string | number;
  title: string;
  subtitle?: string;
  description?: string;
  image: string;
  status?: string;
  venue?: string;
  category?: string;
  actionRoute?: string;
  actionLabel?: string;
}

export interface VoyageSliderProps {
  slides: VoyageSlideItem[];
  activeIndex: number;
  onSlideChange: (index: number) => void;
  autoPlay?: boolean;
  interval?: number;
  className?: string;
}

export default function VoyageSlider({
  slides,
  activeIndex,
  onSlideChange,
  autoPlay = true,
  interval = 5500,
  className = ''
}: VoyageSliderProps) {
  const activeSlideRef = useRef<HTMLDivElement | null>(null);

  const prevIndex = (activeIndex - 1 + slides.length) % slides.length;
  const nextIndex = (activeIndex + 1) % slides.length;

  const handlePrev = useCallback(() => {
    onSlideChange(prevIndex);
  }, [onSlideChange, prevIndex]);

  const handleNext = useCallback(() => {
    onSlideChange(nextIndex);
  }, [onSlideChange, nextIndex]);

  // Auto-play timer
  useEffect(() => {
    if (!autoPlay || slides.length <= 1) return;
    const timer = setInterval(handleNext, interval);
    return () => clearInterval(timer);
  }, [autoPlay, interval, handleNext, slides.length]);

  // Interactive mouse tilt on active slide
  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const card = activeSlideRef.current;
    if (!card) return;
    const rect = card.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;

    const centerX = rect.width / 2;
    const centerY = rect.height / 2;

    const rotX = -((y - centerY) / centerY) * 12;
    const rotY = ((x - centerX) / centerX) * 12;

    const bgPosX = -((x - centerX) / centerX) * 4;
    const bgPosY = -((y - centerY) / centerY) * 4;

    card.style.setProperty('--rotX', `${rotX.toFixed(2)}deg`);
    card.style.setProperty('--rotY', `${rotY.toFixed(2)}deg`);
    card.style.setProperty('--bgPosX', `${bgPosX.toFixed(2)}%`);
    card.style.setProperty('--bgPosY', `${bgPosY.toFixed(2)}%`);
  };

  const handleMouseLeave = () => {
    const card = activeSlideRef.current;
    if (!card) return;
    card.style.setProperty('--rotX', '0deg');
    card.style.setProperty('--rotY', '0deg');
    card.style.setProperty('--bgPosX', '0%');
    card.style.setProperty('--bgPosY', '0%');
  };

  return (
    <div className={`voyage-slider-root ${className}`}>
      {/* Prev Button */}
      <button
        type="button"
        className="voyage-slider-btn prev"
        onClick={handlePrev}
        aria-label="Previous slide"
      >
        <ChevronLeft size={22} />
      </button>

      {/* Stage */}
      <div className="voyage-slides-stage">
        {slides.map((slide, idx) => {
          let status: 'current' | 'prev' | 'next' | 'hidden' = 'hidden';
          if (idx === activeIndex) status = 'current';
          else if (idx === prevIndex) status = 'prev';
          else if (idx === nextIndex) status = 'next';

          const isCurrent = status === 'current';

          return (
            <div
              key={slide.id}
              ref={isCurrent ? activeSlideRef : null}
              className="voyage-slide"
              data-status={status}
              onClick={() => {
                if (!isCurrent) onSlideChange(idx);
              }}
              onMouseMove={isCurrent ? handleMouseMove : undefined}
              onMouseLeave={isCurrent ? handleMouseLeave : undefined}
            >
              <div className="voyage-slide-inner">
                <div className="voyage-slide-image-box">
                  <img
                    src={slide.image}
                    alt={slide.title}
                    className="voyage-slide-img"
                    loading="lazy"
                  />
                  <div className="voyage-slide-overlay" />

                  {/* Status Badge */}
                  {slide.status && (
                    <div className={`voyage-slide-badge ${slide.status.toLowerCase()}`}>
                      {slide.status === 'LIVE' && <span className="hero-live-dot" />}
                      <span>{slide.status}</span>
                    </div>
                  )}

                  {/* Slide Content Overlay */}
                  <div className="voyage-slide-info-card">
                    {slide.category && (
                      <span className="voyage-slide-category">{slide.category}</span>
                    )}
                    <h3 className="voyage-slide-title">{slide.title}</h3>
                    {slide.venue && (
                      <p className="voyage-slide-sub">{slide.venue}</p>
                    )}
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Next Button */}
      <button
        type="button"
        className="voyage-slider-btn next"
        onClick={handleNext}
        aria-label="Next slide"
      >
        <ChevronRight size={22} />
      </button>

      {/* Dots Indicator */}
      <div className="voyage-slider-dots">
        {slides.map((slide, idx) => (
          <button
            key={slide.id}
            type="button"
            className={`voyage-dot-btn ${idx === activeIndex ? 'active' : ''}`}
            onClick={() => onSlideChange(idx)}
            aria-label={`Go to slide ${idx + 1}`}
          />
        ))}
      </div>
    </div>
  );
}
