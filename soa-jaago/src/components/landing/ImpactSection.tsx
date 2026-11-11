import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import gsap from 'gsap';
import { Draggable } from 'gsap/Draggable';
import { GLOBAL_STATS } from '../../data/mockData';
import './ImpactSection.css';

gsap.registerPlugin(Draggable);

interface ImpactCardDef {
  key: string;
  metric: string;
  label: string;
  link: string;
  linkLabel: string;
  watermarkClass: string;
  watermark: React.ReactNode;
}

const CARDS: ImpactCardDef[] = [
  {
    key: 'people',
    metric: `${GLOBAL_STATS.peopleReached.toLocaleString()}+`,
    label: 'People Reached',
    link: '#impact-map',
    linkLabel: 'See impact map',
    watermarkClass: 'people',
    watermark: (
      <svg className="watermark people" viewBox="0 0 120 120" aria-hidden="true">
        <g fill="none" stroke="currentColor" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="60" cy="31" r="13" />
          <circle cx="26" cy="43" r="10" />
          <circle cx="94" cy="43" r="10" />
          <path d="M35 93V82c0-15 11-25 25-25s25 10 25 25v11M7 91V82c0-10 7-18 18-18 5 0 9 2 12 5M113 91V82c0-10-7-18-18-18-5 0-9 2-12 5" />
        </g>
      </svg>
    )
  },
  {
    key: 'trees',
    metric: `${GLOBAL_STATS.treesPlanted.toLocaleString()}+`,
    label: 'Trees Planted',
    link: '/missions',
    linkLabel: 'Plantation drives',
    watermarkClass: 'trees',
    watermark: (
      <svg className="watermark trees" viewBox="0 0 120 120" aria-hidden="true">
        <g fill="none" stroke="currentColor" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round">
          <path d="M60 105V60M60 72C34 72 23 53 23 33c21-2 37 7 37 39ZM60 61c0-24 15-41 39-43 3 24-10 43-39 43Z" />
        </g>
      </svg>
    )
  },
  {
    key: 'volunteers',
    metric: `${GLOBAL_STATS.activeVolunteers.toLocaleString()}+`,
    label: 'Active Volunteers',
    link: '/community',
    linkLabel: 'Join the team',
    watermarkClass: 'volunteers',
    watermark: (
      <svg className="watermark volunteers" viewBox="0 0 120 120" aria-hidden="true">
        <g fill="none" stroke="currentColor" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round">
          <path d="m18 43 18-18 22 15 13-5 31 25-17 25-25-19-14 9-28-19Z" />
          <path d="m45 67 18 17m-7-25 18 18m-8-28 20 20" />
        </g>
      </svg>
    )
  },
  {
    key: 'missions',
    metric: `${GLOBAL_STATS.missionsCompleted.toLocaleString()}+`,
    label: 'Missions Completed',
    link: '/missions',
    linkLabel: 'Explore missions',
    watermarkClass: 'missions',
    watermark: (
      <svg className="watermark missions" viewBox="0 0 120 120" aria-hidden="true">
        <g fill="none" stroke="currentColor" strokeWidth="5" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="54" cy="67" r="39" />
          <circle cx="54" cy="67" r="24" />
          <circle cx="54" cy="67" r="9" />
          <path d="m56 65 43-43m-18 0h18v18" />
        </g>
      </svg>
    )
  },
  {
    key: 'donors',
    metric: `${GLOBAL_STATS.donors.toLocaleString()}+`,
    label: 'Donors',
    link: '/donate',
    linkLabel: 'Donate blood',
    watermarkClass: 'donors',
    watermark: (
      <svg className="watermark donors" viewBox="0 0 120 120" aria-hidden="true">
        <path d="M60 12C46 34 28 54 28 75a32 32 0 0 0 64 0C92 54 74 34 60 12Z" fill="none" stroke="currentColor" strokeWidth="5" strokeLinejoin="round" />
        <path d="M43 76c0 10 7 18 17 20" fill="none" stroke="currentColor" strokeWidth="5" strokeLinecap="round" />
      </svg>
    )
  }
];

export default function ImpactSection() {
  const rootRef = useRef<HTMLElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const viewportRef = useRef<HTMLDivElement>(null);
  const shellRef = useRef<HTMLDivElement>(null);

  const [canPrev, setCanPrev] = useState(false);
  const [canNext, setCanNext] = useState(false);
  const [isOverflowing, setIsOverflowing] = useState(false);

  useEffect(() => {
    const root = rootRef.current;
    const track = trackRef.current;
    const viewport = viewportRef.current;
    if (!root || !track || !viewport) return;

    let draggableInstance: globalThis.Draggable | null = null;
    let maxScroll = 0;
    let slideWidth = 1;

    const measure = () => {
      const cards = track.querySelectorAll('.our-impact__card');
      if (!cards.length) return;
      const trackStyle = window.getComputedStyle(track);
      const gap = parseFloat(trackStyle.columnGap || trackStyle.gap) || 22;
      slideWidth = Math.max(1, cards[0].getBoundingClientRect().width + gap);
      maxScroll = Math.max(0, track.scrollWidth - viewport.clientWidth);
      const overflow = maxScroll > 2;
      setIsOverflowing(overflow);
      updateControls();
    };

    const updateControls = () => {
      const x = Number(gsap.getProperty(track, 'x')) || 0;
      setCanPrev(x < -2);
      setCanNext(x > -maxScroll + 2);
    };

    const setup = () => {
      measure();
      if (draggableInstance) {
        draggableInstance.kill();
        draggableInstance = null;
      }

      if (maxScroll > 2) {
        const instances = Draggable.create(track, {
          type: 'x',
          bounds: { minX: -maxScroll, maxX: 0 },
          edgeResistance: 0.85,
          allowNativeTouchScrolling: true,
          snap: {
            x: (val) => Math.round(val / slideWidth) * slideWidth
          },
          onPress: () => viewport.classList.add('is-dragging'),
          onRelease: () => viewport.classList.remove('is-dragging'),
          onDrag: updateControls,
          onThrowUpdate: updateControls,
          onThrowComplete: updateControls
        });
        draggableInstance = instances[0];
      } else {
        gsap.set(track, { x: 0 });
      }
      updateControls();
    };

    setup();

    const ro = new ResizeObserver(() => {
      setup();
    });
    ro.observe(viewport);

    return () => {
      ro.disconnect();
      if (draggableInstance) {
        draggableInstance.kill();
      }
    };
  }, []);

  const slideBy = (direction: 'prev' | 'next') => {
    const track = trackRef.current;
    const viewport = viewportRef.current;
    if (!track || !viewport) return;

    const cards = track.querySelectorAll('.our-impact__card');
    if (!cards.length) return;
    const gap = 22;
    const slideWidth = cards[0].getBoundingClientRect().width + gap;
    const maxScroll = Math.max(0, track.scrollWidth - viewport.clientWidth);
    const curX = Number(gsap.getProperty(track, 'x')) || 0;

    let targetX = direction === 'next' ? curX - slideWidth : curX + slideWidth;
    targetX = Math.max(-maxScroll, Math.min(0, targetX));

    gsap.to(track, {
      x: targetX,
      duration: 0.45,
      ease: 'power3.out',
      onUpdate: () => {
        setCanPrev(targetX < -2);
        setCanNext(targetX > -maxScroll + 2);
      }
    });
  };

  return (
    <section className="our-impact" ref={rootRef} id="our-impact" aria-label="Our Impact statistics">
      <header className="impact-header">
        <div className="heading-group">
          <h1>Our Impact</h1>
          <span className="live-pill">
            <span className="live-dot" />
            Live Data
          </span>
        </div>
        <p>Real change, verified across Bhubaneswar and Odisha.</p>
      </header>

      <div className={`our-impact__carousel-shell${isOverflowing ? ' is-overflowing' : ''}`} ref={shellRef}>
        <button
          className="carousel-control"
          type="button"
          onClick={() => slideBy('prev')}
          disabled={!canPrev}
          aria-label="Previous impact cards"
        >
          <span aria-hidden="true">←</span>
        </button>

        <div
          className="our-impact__viewport"
          ref={viewportRef}
          role="region"
          aria-roledescription="carousel"
          aria-label="Our impact statistics"
          tabIndex={0}
        >
          <div className="our-impact__grid carousel" ref={trackRef}>
            {CARDS.map((card, idx) => (
              <article
                className="our-impact__card"
                key={card.key}
                role="group"
                aria-roledescription="slide"
                aria-label={`${idx + 1} of ${CARDS.length}`}
              >
                {card.watermark}
                <strong className="metric">{card.metric}</strong>
                <h2>{card.label}</h2>
                <Link to={card.link}>
                  {card.linkLabel} <span aria-hidden="true">→</span>
                </Link>
              </article>
            ))}
          </div>
        </div>

        <button
          className="carousel-control"
          type="button"
          onClick={() => slideBy('next')}
          disabled={!canNext}
          aria-label="Next impact cards"
        >
          <span aria-hidden="true">→</span>
        </button>
      </div>

      <p className="hint">Drag or swipe the cards. Use ← / → when focused.</p>
    </section>
  );
}
