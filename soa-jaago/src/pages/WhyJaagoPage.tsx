'use client';
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, ChevronDown } from 'lucide-react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { installReveal } from '../lib/reveal';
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
      // (they start hidden in CSS so the pre-rendered page doesn't flash them before the animation)
      // one word at a time: "JAAGO" → "means" → "Awaken.", each rising out of a soft blur
      // (starts at once on arrival; opacity + transform only, no blur filter, so it stays smooth on any device)
      const words = gsap.timeline({ delay: 0.05, defaults: { ease: 'power3.out' } });
      words.fromTo(
        '.wj-hero__word',
        { yPercent: 105 * travel, opacity: 0 },
        { yPercent: 0, opacity: 1, duration: 0.9 * pace, stagger: 0.26 * pace, force3D: true },
      );
      words.fromTo('.wj-hero__sub, .wj-hero__cue', { opacity: 0, y: 20 * travel }, { opacity: 1, y: 0, duration: 0.8 * pace, stagger: 0.15 * pace, ease: 'power2.out' }, '-=0.35');

      // Hero parallax out
      gsap.to('.wj-hero__media', {
        yPercent: 18 * travel,
        scale: calm ? 1.02 : 1.08,
        ease: 'none',
        scrollTrigger: { trigger: '.wj-hero', start: 'top top', end: 'bottom top', scrub: 0.6 },
      });

      // Belief: words light up as you scroll
      gsap.fromTo(
        '.wj-belief__word',
        { opacity: 0.14 },
        {
          opacity: 1,
          stagger: 0.05,
          ease: 'none',
          scrollTrigger: { trigger: '.wj-belief', start: 'top 70%', end: 'bottom 55%', scrub: 0.5 },
        }
      );

      // Fade-ups for blocks and the approach steps: compositor CSS transitions (lib/reveal.ts), which start
      // reliably on arrival and also catch copy that arrives later from the site-content API.
      gsap.fromTo(
        '.wj-steps__line span',
        { scaleX: 0 },
        { scaleX: 1, ease: 'none', scrollTrigger: { trigger: '.wj-steps', start: 'top 75%', end: 'bottom 60%', scrub: 0.5 } }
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
    const stopReveal = installReveal(root, { blocks: '.wj-rise, .wj-step', stagger: 140 });

    // Trigger positions are measured now, but photos and web fonts that finish loading later make the
    // page taller, which would leave reveals firing late (or blocks waiting hidden). Re-measure once
    // they settle; debounced so a burst of image loads costs one refresh.
    let refreshTimer = 0;
    const refresh = () => {
      window.clearTimeout(refreshTimer);
      refreshTimer = window.setTimeout(() => ScrollTrigger.refresh(), 120);
    };
    const pending = [...root.querySelectorAll('img')].filter((img) => !img.complete);
    pending.forEach((img) => img.addEventListener('load', refresh, { once: true }));
    document.fonts?.ready.then(refresh).catch(() => {});
    window.addEventListener('load', refresh, { once: true });

    return () => {
      window.clearTimeout(refreshTimer);
      pending.forEach((img) => img.removeEventListener('load', refresh));
      window.removeEventListener('load', refresh);
      stopReveal();
      ctx.revert();
    };
  }, []);

  // Site copy arrives from the API after the first paint and changes the page height: re-measure the scroll triggers.
  useEffect(() => {
    const t = window.setTimeout(() => ScrollTrigger.refresh(), 80);
    return () => window.clearTimeout(t);
  }, [REALITIES, PRINCIPLES, APPROACH, ENVISION]);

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
              <span className="wj-hero__line">
                <span className="wj-hero__word">JAAGO</span> <span className="wj-hero__word">means</span>
              </span>
            </span>
            <span className="wj-mask">
              <span className="wj-hero__line wj-hero__line--accent">
                <span className="wj-hero__word">Awaken.</span>
              </span>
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
