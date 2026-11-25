'use client';
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, ChevronDown } from 'lucide-react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import PublicNavbar from '../components/landing/PublicNavbar';
import ShaderWaves from '../components/ui/ShaderWaves';
import GoldButton from '../components/ui/GoldButton';
import { GALLERY_ITEMS } from '../data/galleryData';
import {
  WHY_HERO_VIDEO as DEFAULT_HERO_VIDEO,
  REALITIES as DEFAULT_REALITIES,
  PRINCIPLES as DEFAULT_PRINCIPLES,
  APPROACH as DEFAULT_APPROACH,
  ENVISION as DEFAULT_ENVISION,
} from '../data/aboutContent';
import { useSiteSection } from '../lib/publicData';
import './WhyJaagoPage.css';

/** Bottom → top: deep navy with a brighter blue band so the waves read on the dark page. */
const WJ_WAVES = ['#02061a', '#061235', '#0b2257', '#16397a', '#22528f', '#0f2552', '#050b1f'];

gsap.registerPlugin(ScrollTrigger);

/**
 * /why-jaago — WHY JAAGO?
 * Cinematic, dark, emotionally paced page: why the initiative exists and an
 * invitation to join. Distinct from /about (Our Story), which is editorial.
 */

const byCategory = (cat: string, n = 0) => GALLERY_ITEMS.filter((g) => g.category === cat)[n] ?? GALLERY_ITEMS[n];

// Documentary photos for each reality (closest gallery category)
const REALITY_PHOTOS = [
  byCategory('Education', 1),
  byCategory('Health', 1),
  byCategory('Awareness', 2),
  byCategory('Social Care', 1),
  byCategory('Environment', 2),
  byCategory('Community', 2),
];

const BELIEF =
  'No single person can fix a village, a city or a habit. But a hundred people who each give a little — an hour, a book, a conversation — can change what a whole community believes is possible. Change is not a solo act. It is a collective one.';

export default function WhyJaagoPage() {
  // the copy is edited by the admin (public/site-content/); until a section is saved the page shows its default text
  const WHY_HERO_VIDEO = useSiteSection('why-hero-video', DEFAULT_HERO_VIDEO);
  const REALITIES = useSiteSection('why-realities', DEFAULT_REALITIES);
  const PRINCIPLES = useSiteSection('why-principles', DEFAULT_PRINCIPLES);
  const APPROACH = useSiteSection('why-approach', DEFAULT_APPROACH);
  const ENVISION = useSiteSection('why-envision', DEFAULT_ENVISION);
  const rootRef = useRef<HTMLDivElement>(null);
  const [videoOk, setVideoOk] = useState(true);
  const [reality, setReality] = useState(0);

  // New page → start at the top (router keeps the previous scroll position)
  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  // Scroll choreography
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    // Reduced motion: the same reveals still play (they're part of the page's design), just calmer —
    // shorter travel, quicker fades and a lighter parallax.
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const travel = calm ? 0.35 : 1;
    const pace = calm ? 0.6 : 1;
    const ctx = gsap.context(() => {
      // Hero lines rise in
      gsap.from('.wj-hero__line', { yPercent: 110 * travel, opacity: 0, duration: 1.1 * pace, stagger: 0.14 * pace, ease: 'power4.out', delay: 0.2 });
      gsap.from('.wj-hero__sub, .wj-hero__cue', { opacity: 0, y: 20 * travel, duration: 0.9 * pace, delay: 0.9 * pace, stagger: 0.15 * pace });

      // Hero parallax out
      gsap.to('.wj-hero__media', {
        yPercent: 18 * travel,
        scale: calm ? 1.02 : 1.08,
        ease: 'none',
        scrollTrigger: { trigger: '.wj-hero', start: 'top top', end: 'bottom top', scrub: true },
      });

      // Belief: words light up as you scroll
      gsap.fromTo(
        '.wj-belief__word',
        { opacity: 0.14 },
        {
          opacity: 1,
          stagger: 0.05,
          ease: 'none',
          scrollTrigger: { trigger: '.wj-belief', start: 'top 70%', end: 'bottom 55%', scrub: true },
        }
      );

      // Generic fade-up for blocks
      gsap.utils.toArray<HTMLElement>('.wj-rise').forEach((el) => {
        gsap.from(el, {
          opacity: 0,
          y: 50 * travel,
          duration: 0.9 * pace,
          ease: 'power3.out',
          scrollTrigger: { trigger: el, start: 'top 85%', once: true },
        });
      });

      // Approach: steps switch on one after another
      gsap.from('.wj-step', {
        opacity: 0.2,
        y: 30 * travel,
        stagger: 0.18 * pace,
        duration: 0.7 * pace,
        ease: 'power2.out',
        scrollTrigger: { trigger: '.wj-steps', start: 'top 75%', once: true },
      });
      gsap.fromTo(
        '.wj-steps__line span',
        { scaleX: 0 },
        { scaleX: 1, ease: 'none', scrollTrigger: { trigger: '.wj-steps', start: 'top 75%', end: 'bottom 60%', scrub: true } }
      );

      // Principles: outlined words fill as they pass
      gsap.utils.toArray<HTMLElement>('.wj-principle').forEach((el) => {
        ScrollTrigger.create({
          trigger: el,
          start: 'top 65%',
          end: 'bottom 35%',
          toggleClass: 'is-active',
        });
      });
    }, root);
    return () => ctx.revert();
  }, []);

  // The Reality: active item drives the sticky photo
  useEffect(() => {
    const items = rootRef.current?.querySelectorAll<HTMLElement>('.wj-reality__item');
    if (!items) return;
    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((e) => {
          if (e.isIntersecting) setReality(Number((e.target as HTMLElement).dataset.i));
        });
      },
      { rootMargin: '-45% 0px -45% 0px' }
    );
    items.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, []);

  const heroPoster = byCategory('Rural Outreach', 0).image;

  return (
    <div className="why-jaago" ref={rootRef}>
      {/* Landing-page waves shader in a deep-navy tone, behind everything after the hero */}
      <div className="wj-waves" aria-hidden="true">
        <ShaderWaves speed={0.3} drift={0.4} colors={WJ_WAVES} vignette={0.32} grain={0.08} />
      </div>
      <PublicNavbar />

      {/* 1 — Cinematic hero */}
      <section className="wj-hero">
        <div className="wj-hero__media" aria-hidden="true">
          <img className="wj-hero__poster" src={heroPoster} alt="" />
          {videoOk && (
            <video
              className="wj-hero__video"
              src={WHY_HERO_VIDEO}
              poster={heroPoster}
              autoPlay
              muted
              loop
              playsInline
              preload="metadata"
              onError={() => setVideoOk(false)}
            />
          )}
        </div>
        <div className="wj-hero__veil" aria-hidden="true" />
        <div className="wj-hero__content">
          <span className="wj-eyebrow">Why JAAGO?</span>
          <h1 className="wj-hero__title">
            <span className="wj-mask">
              <span className="wj-hero__line">JAAGO means</span>
            </span>
            <span className="wj-mask">
              <span className="wj-hero__line wj-hero__line--accent">Awaken.</span>
            </span>
          </h1>
          <p className="wj-hero__sub">Because the change we keep waiting for is the change we make — together.</p>
          <a href="#reality" className="wj-hero__cue">
            Scroll to see why <ChevronDown size={18} />
          </a>
        </div>
      </section>

      {/* 2 — The Reality */}
      <section id="reality" className="wj-reality">
        <div className="wj-wrap wj-reality__grid">
          <div className="wj-reality__sticky" aria-hidden="true">
            {REALITY_PHOTOS.map((p, i) => (
              <img key={p.image} src={p.image} alt="" className={i === reality ? 'is-on' : ''} loading="lazy" />
            ))}
            <span className="wj-reality__count">
              {String(reality + 1).padStart(2, '0')} / {String(REALITIES.length).padStart(2, '0')}
            </span>
          </div>
          <div>
            <span className="wj-eyebrow wj-rise">The Reality</span>
            <h2 className="wj-h2 wj-rise">The problems are close to home.</h2>
            {REALITIES.map((r, i) => (
              <article key={r.title} className={`wj-reality__item${i === reality ? ' is-on' : ''}`} data-i={i}>
                <span className="wj-reality__pillar">{r.pillar}</span>
                <h3>{r.title}</h3>
                <p>{r.text}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      {/* 3 — Our Belief */}
      <section className="wj-belief">
        <div className="wj-wrap">
          <span className="wj-eyebrow">Our Belief</span>
          <p className="wj-belief__text" aria-label={BELIEF}>
            {BELIEF.split(' ').map((w, i) => (
              <span key={i} className="wj-belief__word" aria-hidden="true">
                {w}{' '}
              </span>
            ))}
          </p>
        </div>
      </section>

      {/* 4 — Our Principles */}
      <section className="wj-principles">
        <div className="wj-wrap">
          <span className="wj-eyebrow wj-rise">Our Principles</span>
          <ol className="wj-principles__list">
            {PRINCIPLES.map((p, i) => (
              <li key={p.name} className="wj-principle">
                <span className="wj-principle__n">{String(i + 1).padStart(2, '0')}</span>
                <span className="wj-principle__name">{p.name}</span>
                <p>{p.text}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* 5 — Our Approach */}
      <section className="wj-approach">
        <div className="wj-wrap">
          <span className="wj-eyebrow wj-rise">Our Approach</span>
          <h2 className="wj-h2 wj-rise">From an idea in a thread to change on the ground.</h2>
          <div className="wj-steps">
            <div className="wj-steps__line" aria-hidden="true">
              <span />
            </div>
            {APPROACH.map((s, i) => (
              <div key={s.step} className="wj-step">
                <span className="wj-step__dot">{i + 1}</span>
                <h3>{s.step}</h3>
                <p>{s.text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 6 — The Change We Envision */}
      <section className="wj-envision">
        <img className="wj-envision__bg" src={byCategory('Youth Action', 1).image} alt="" aria-hidden="true" loading="lazy" />
        <div className="wj-envision__veil" aria-hidden="true" />
        <div className="wj-wrap wj-envision__inner">
          <span className="wj-eyebrow wj-rise">The Change We Envision</span>
          <h2 className="wj-h2 wj-rise">Imagine a campus where…</h2>
          <ul>
            {ENVISION.map((e) => (
              <li key={e} className="wj-rise">
                {e}
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* 7 — Final CTA */}
      <section className="wj-cta">
        <img className="wj-cta__bg" src="/images/why-jaago/signup.webp" alt="" aria-hidden="true" loading="lazy" />
        <div className="wj-cta__veil" aria-hidden="true" />
        <div className="wj-wrap wj-cta__inner wj-rise">
          <h2>
            Don’t just read about change.
            <br />
            <span>Be the reason for it.</span>
          </h2>
          <p>Join JAAGO, pick a mission, and start with one hour.</p>
          <div className="wj-cta__actions">
            <GoldButton to="/login" icon={<ArrowRight size={17} />}>
              Join JAAGO
            </GoldButton>
            <GoldButton to="/events">Explore missions</GoldButton>
            <Link to="/about" className="wj-btn wj-btn--link">
              Read our story →
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
