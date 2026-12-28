import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { MapPin, Clock, Users, ArrowRight, ShieldCheck } from 'lucide-react';
import gsap from 'gsap';
import { TextPlugin } from 'gsap/TextPlugin';
import type { EventItem } from '../../data/mockData';
import { useEvents, useMapMarkers } from '../../lib/publicData';
import { lazyClient } from '../../lib/clientOnly';
import FocusStackSlider from '../ui/FocusStackSlider';
import ElectricBorder from '../ui/ElectricBorder';

// The perspective photo wall behind the hero is decoration (aria-hidden, ~420 elements, 200 photos).
// It is added once the browser is idle after load, so it doesn't lengthen hydration or compete with
// the hero text and the slider's front photo (the LCP image); it fades in (HeroPosterGallery.css).
const HeroPosterGallery = lazyClient(() => import('../ui/HeroPosterGallery'), { whenIdle: true });

// soft aurora mesh behind the hero (pure CSS, no script work)
import HeroAurora from '../ui/HeroAurora';
import './HeroSection.css';

gsap.registerPlugin(TextPlugin);

const STATUS_ORDER = { LIVE: 0, UPCOMING: 1, COMPLETED: 2 };

/** Shown only until the first events arrive (or when there are none). */
const NO_EVENT: EventItem = {
  id: 'none', title: 'Join a JAAGO mission', description: '', status: 'UPCOMING', image: '/images/jaago-logo.png',
  date: '', startTime: '', venue: 'Bhubaneswar', contact: '', category: 'JAAGO', actionLabel: 'Get Involved', actionRoute: '/events',
};

interface HeroHeadlineDef {
  full: string;
  line1: string;
  line2Pre: string;
  accent: string;
  line2Post: string;
}

const EVENT_HEADLINES: Record<string, HeroHeadlineDef> = {
  default: {
    full: 'Small acts. A bigger tomorrow.',
    line1: 'Small acts.',
    line2Pre: 'A ',
    accent: 'bigger',
    line2Post: ' tomorrow.'
  },
  e0: {
    // Today's Teaching Drive (rural classrooms)
    full: 'Today, a village classroom learns with us.',
    line1: 'Today, a village',
    line2Pre: 'classroom ',
    accent: 'learns with us.',
    line2Post: ''
  },
  e1: {
    // Blood Donation Camp (SUM Hospital)
    full: 'Be the reason someone gets to go home.',
    line1: 'Be the reason',
    line2Pre: 'someone gets to ',
    accent: 'go home.',
    line2Post: ''
  },
  e2: {
    // Mega Plantation Drive (Lingraj Belt)
    full: 'Let every tree become a promise for tomorrow.',
    line1: 'Let every tree',
    line2Pre: 'become a promise ',
    accent: 'for tomorrow.',
    line2Post: ''
  },
  e3: {
    // Teaching Mission (Sundarpada)
    full: 'Give every child a chance to dream bigger.',
    line1: 'Give every child',
    line2Pre: 'a chance to dream ',
    accent: 'bigger.',
    line2Post: ''
  },
  e4: {
    // Anti-Addiction Awareness Rally
    full: 'Small care. Stronger, healthier communities.',
    line1: 'Small care.',
    line2Pre: 'Stronger, ',
    accent: 'healthier communities.',
    line2Post: ''
  },
  e5: {
    // Poster Making Competition
    full: 'Express the change you want to see.',
    line1: 'Express the change',
    line2Pre: 'you want to ',
    accent: 'see.',
    line2Post: ''
  }
};

/* ── Curiosity chips: one appears under the CTA per poster, rotating in order ── */
interface CuriosityChip {
  id: string;
  text: string;
  target: string;
  color: string;
}

function makeChips(markerCount: number): CuriosityChip[] {
  return [
    {
      id: 'missions',
      text: markerCount ? `📍 ${markerCount} Active Missions across Bhubaneswar` : '📍 Explore active missions across Bhubaneswar',
      target: 'impact-map',
      color: '#047857'
    },
    {
      id: 'leaderboard',
      text: '🏆 Who makes it to the JAAGO Honour Wall this year? Visit the Hall of Fame',
      target: 'hall-of-fame',
      color: '#b45309'
    },
    {
      id: 'community',
      text: '🔥 See what the community is discussing in Jaago Voices — join the debate',
      target: 'community',
      color: '#7c3aed'
    },
    {
      id: 'donate',
      text: '🎁 Got old books or clothes? Donate & take a pledge',
      target: 'pledge-donate',
      color: '#be123c'
    }
  ];
}

function scrollToSection(id: string) {
  const el = document.getElementById(id);
  if (!el) return;
  const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  el.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
}

function CuriosityChipLine({ chip }: { chip: CuriosityChip }) {
  const [typed, setTyped] = useState(0);
  // Array.from keeps emoji surrogate pairs intact while typing
  const chars = Array.from(chip.text);
  const total = chars.length;

  useEffect(() => {
    setTyped(0);
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduce) {
      setTyped(total);
      return;
    }
    let n = 0;
    let timer: ReturnType<typeof setTimeout>;
    const step = () => {
      n += 1;
      setTyped(n);
      if (n < total) timer = setTimeout(step, 24);
    };
    // Start after the headline typewriter has had a head start
    timer = setTimeout(step, 650);
    return () => clearTimeout(timer);
  }, [total]);

  const done = typed >= total;
  const visible = chars.slice(0, typed).join('');

  return (
    <a
      href={`#${chip.target}`}
      className={`hero-curiosity${done ? ' is-done' : ''}`}
      style={{ '--chip-color': chip.color } as React.CSSProperties}
      aria-label={`${chip.text} — scroll down`}
      onClick={(e) => {
        e.preventDefault();
        scrollToSection(chip.target);
      }}
    >
      <span className="hero-curiosity__text">{visible}</span>
      {!done && <span className="hero-curiosity__caret" aria-hidden="true" />}
      <span className="hero-curiosity__arrow" aria-hidden="true">
        ↓
      </span>
    </a>
  );
}

export default function HeroSection() {
  const [idx, setIdx] = useState(0);
  const { data: events } = useEvents();
  const { data: markers } = useMapMarkers();
  const sorted = useMemo(
    () => [...events].sort((a, b) => STATUS_ORDER[a.status] - STATUS_ORDER[b.status]),
    [events],
  );
  const chips = useMemo(() => makeChips(markers.length), [markers.length]);
  const event = sorted[idx] || sorted[0] || NO_EVENT;
  const currentHeadline = (event && EVENT_HEADLINES[event.id]) || EVENT_HEADLINES.default;

  const seg1Ref = useRef<HTMLSpanElement>(null);
  const seg2Ref = useRef<HTMLSpanElement>(null);
  const seg3Ref = useRef<HTMLSpanElement>(null);
  const seg4Ref = useRef<HTMLSpanElement>(null);
  const cursorRef = useRef<HTMLSpanElement>(null);

  const isLive = event.status === 'LIVE';
  const chip = chips[idx % chips.length];

  // Continuous blinking cursor
  useEffect(() => {
    if (!cursorRef.current) return;
    const blink = gsap.to(cursorRef.current, {
      opacity: 0,
      duration: 0.5,
      repeat: -1,
      yoyo: true,
      ease: 'power2.inOut'
    });
    return () => {
      blink.kill();
    };
  }, []);

  // Synchronized dynamic typewriter on slide / poster change
  useEffect(() => {
    // Reset segments before typing
    if (seg1Ref.current) seg1Ref.current.textContent = '';
    if (seg2Ref.current) seg2Ref.current.textContent = '';
    if (seg3Ref.current) seg3Ref.current.textContent = '';
    if (seg4Ref.current) seg4Ref.current.textContent = '';

    const s1 = currentHeadline.line1 || '';
    const s2 = currentHeadline.line2Pre || '';
    const s3 = currentHeadline.accent || '';
    const s4 = currentHeadline.line2Post || '';
    const totalChars = s1.length + s2.length + s3.length + s4.length;

    let charCount = 0;
    let timerId: ReturnType<typeof setTimeout> | null = null;

    const step = () => {
      charCount++;
      let rem = charCount;

      // Line 1
      const take1 = Math.min(rem, s1.length);
      if (seg1Ref.current) seg1Ref.current.textContent = s1.slice(0, take1);
      rem -= take1;

      // Line 2 Pre
      const take2 = Math.min(rem, s2.length);
      if (seg2Ref.current) seg2Ref.current.textContent = s2.slice(0, take2);
      rem -= take2;

      // Accent
      const take3 = Math.min(rem, s3.length);
      if (seg3Ref.current) seg3Ref.current.textContent = s3.slice(0, take3);
      rem -= take3;

      // Line 2 Post
      const take4 = Math.min(rem, s4.length);
      if (seg4Ref.current) seg4Ref.current.textContent = s4.slice(0, take4);

      if (charCount < totalChars) {
        timerId = setTimeout(step, 30);
      }
    };

    // Small initial delay so poster transition begins cleanly
    timerId = setTimeout(step, 80);

    return () => {
      if (timerId) clearTimeout(timerId);
    };
  }, [idx, currentHeadline]);

  return (
    <section className="hero-section">
      {/* Bottom Infinite Poster Gallery Background (Scoped strictly to bottom 30-35% of Hero) */}
      <HeroAurora />
      <HeroPosterGallery />

      <div className="hero-inner">
        {/* Left Column — Text Details & Live Actions */}
        <div className="hero-left">
          <div className="hero-badge-row">
            {isLive ? (
              <div className="hero-live-badge live">
                <span className="hero-live-dot" />
                LIVE INITIATIVE
              </div>
            ) : event.status === 'UPCOMING' ? (
              <div className="hero-live-badge upcoming">
                <span className="hero-upcoming-dot" />
                UPCOMING MISSION
              </div>
            ) : (
              <div className="hero-live-badge completed">
                <ShieldCheck size={14} />
                COMPLETED ARCHIVE
              </div>
            )}
          </div>

          <h1 className="hero-heading">
            <span className="sr-only">{currentHeadline.full}</span>
            <span
              aria-hidden="true"
              className="hero-heading-animated"
              data-typewriter
              data-typewriter-text="Small acts. A bigger tomorrow."
            >
              <span ref={seg1Ref}></span>
              <br />
              <span ref={seg2Ref}></span>
              <span ref={seg3Ref} className="hero-heading-highlight"></span>
              <span ref={seg4Ref}></span>
              <span ref={cursorRef} className="hero-typewriter-cursor">|</span>
            </span>
          </h1>

          <p className="hero-subtitle">
            See the good happening across Siksha 'O' Anusandhan university and our broader community.
          </p>

          {/* Synchronized Event Card Info with Electric Border snugly maintained at card borders */}
          <ElectricBorder
            color="#2563eb"
            glowColor="#60a5fa"
            borderRadius={16}
            speed={0.75}
            thickness={1.2}
            glow={0.45}
            intensity={0.85}
            spread={0.08}
            chaos={0.12}
            strands={3}
            arcs={0}
            offset={-0.5}
            interactive={true}
            className="hero-electric-border-wrap"
          >
            <div className="hero-event-details-card">
              <div className="hero-event-header">
                <span className="hero-event-category">{event.category}</span>
              </div>

              <h3 className="hero-event-title">{event.title}</h3>

              <div className="hero-event-meta-list">
                <div className="hero-event-meta-item">
                  <Clock size={15} className="meta-icon" />
                  <span>{event.startTime ? `${event.date} · ${event.startTime}` : event.date}</span>
                </div>
                <div className="hero-event-meta-item">
                  <MapPin size={15} className="meta-icon" />
                  <span>{event.venue}</span>
                </div>
                <div className="hero-event-meta-item">
                  <Users size={15} className="meta-icon" />
                  <span>
                    {event.volunteers
                      ? `${event.volunteers.current} / ${event.volunteers.total} volunteers`
                      : 'Community-led'}
                  </span>
                </div>
              </div>
            </div>
          </ElectricBorder>

          {/* Action CTA + rotating curiosity line (scrolls to a section below) */}
          <div className="hero-buttons">
            <Link to={event.actionRoute || '/events'} className="hero-btn-primary">
              <span>{event.actionLabel || 'Get Involved'}</span>
              <ArrowRight size={16} />
            </Link>
            <CuriosityChipLine key={chip.id + idx} chip={chip} />
          </div>
        </div>

        {/* Right Column — stacked focus poster slider (5s auto-slide, pause button) */}
        <div className="hero-right">
          <FocusStackSlider slides={sorted} activeIndex={idx} onSlideChange={setIdx} interval={5000} />
        </div>
      </div>
    </section>
  );
}
