'use client';
import { useEffect, useRef } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import PublicNavbar from '../components/landing/PublicNavbar';
import SOSMarquee from '../components/landing/SOSMarquee';
import HeroSection from '../components/landing/HeroSection';
import JaagoInAction from '../components/landing/JaagoInAction';
import WhatIsJaago from '../components/landing/WhatIsJaago';
import CommunitySpotlight from '../components/landing/CommunitySpotlight';
import ActiveMissions from '../components/landing/ActiveMissions';
import HallOfFame from '../components/landing/HallOfFame';
import SubmissionGallery from '../components/landing/SubmissionGallery';
import PledgeDonate from '../components/landing/PledgeDonate';
import CompactOurImpact from '../components/landing/CompactOurImpact';
import CTAFooter from '../components/landing/CTAFooter';
import ScrollTrail from '../components/landing/ScrollTrail';
import { lazyClient } from '../lib/clientOnly';
import { installReveal } from '../lib/reveal';
import { installMobileSwipe } from '../lib/mobileSwipe';
import { endScrollCalm, pulseScrollCalm } from '../lib/scrollCalm';
import { JAAGO_WAVE_COLORS, JAAGO_WAVE_COLORS_NIGHT } from '../components/ui/waveColors';
import { useTheme } from '../lib/theme';
import './LandingPage.css';

// The full-screen WebGL background starts once the browser is idle after load, so compiling its
// shaders and drawing the first frames doesn't compete with the hero text and photo. It fades in
// (LandingPage.css). Only the chosen background's code is downloaded.
const ShaderWaves = lazyClient(() => import('../components/ui/ShaderWaves'), { whenIdle: true });
const OceanicDrift = lazyClient(() => import('../components/ui/OceanicDrift'), { whenIdle: true });
const GradientWaves = lazyClient(() => import('../components/ui/GradientWaves'), { whenIdle: true });

gsap.registerPlugin(ScrollTrigger);

/**
 * Background behind everything below the hero.
 *  'shaderWaves' — 21st.dev "Waves" shader, white → blue → dark-blue bottom (speed 30 %, drift 0.4)
 *  'oceanic'     — slow foggy ocean gradient with grain (WebGL shader, lightweight)
 *  'waves'       — previous GradientWaves 3D wave field
 * Switch here to compare.
 */
const LANDING_BACKGROUND = 'shaderWaves' as 'shaderWaves' | 'oceanic' | 'waves';

export default function LandingPage() {
  const containerRef = useRef<HTMLDivElement>(null);

  // Fade Up on Scroll — every landing section except the Submission Gallery and the CTA/footer.
  // Blocks fade in and rise 44px (1.5s, slow and smooth) as they reach 88% of the viewport; blocks arriving together
  // are revealed one after another in page order (0.13s apart).
  // Not gated by prefers-reduced-motion (by product decision). Active Missions cards keep the
  // elastic wobble entrance when motion is allowed, so they get this fade-up only when the wobble is skipped.
  useEffect(() => {
    const root = containerRef.current;
    if (!root) return;
    const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const selectors = [
      // Our live impact
      '.live-impact-header',
      '.live-impact-grid .impact-bento-card',
      // JAAGO in Action
      '.jaago-impact-section .jaago-section-heading',
      '.jaago-tabs-wrap',
      '.jaago-bento-section',
      '.jaago-growth-panel',
      '.jaago-overview-panel',
      // What is JAAGO
      '.wij-head',
      '.wij-grid',
      // Community Spotlight
      '.jaago-community-heading',
      '.jaago-community-grid > *',
      // Active Missions
      '.missions-sec .section-header',
      // Hall of Fame
      '.hof-header',
      '.hof-podium-step',
      '.hof-honour-wall',
      // Pledge Wall & Donate
      '.pd-reward-badge',
      '.pd-grid > .pd-pledge',
      '.pd-grid > .pd-donate'
    ];
    if (reduceMotion) selectors.push('.missions-sec__card');

    // Reveals run as CSS transitions on the compositor (lib/reveal.ts), so they stay smooth while data and images
    // load. Blocks that enter together go in page order, 110 ms apart; content that mounts later is picked up too.
    // phones: each grid of cards becomes a swipe row (one card + a peek of the next, dots below). Installed before the
    // reveals so a row's cards are revealed together.
    const stopSwipe = installMobileSwipe(
      root,
      '.live-impact-grid, .jaago-impact-section .magic-bento, .wij-grid, .jaago-community-grid, .missions-sec__grid, .hof-honour-grid',
    );
    const stopReveal = installReveal(root, {
      blocks: selectors.join(', '),
      words:
        '.jaago-section-heading h2, .jaago-community-title-row h2, .missions-sec .section-title, .hof-title, .sg-driftwall__heading h2, .neo-impact-title, .compact-impact-title, .pd-pledge__title, .pd-donate__heading, [data-word-slide]',
    });

    // Images / map tiles shift layout after load — recompute trigger positions
    let refreshTimer = 0;
    const refresh = () => {
      window.clearTimeout(refreshTimer);
      refreshTimer = window.setTimeout(() => ScrollTrigger.refresh(), 150);
    };
    window.addEventListener('load', refresh);
    const t = setTimeout(refresh, 1200);
    // lazy sections (map, dome gallery) and late images change the page height: re-measure, debounced
    let lastHeight = root.offsetHeight;
    const ro = new ResizeObserver(() => {
      const h = root.offsetHeight;
      if (Math.abs(h - lastHeight) > 4) {
        lastHeight = h;
        refresh();
      }
    });
    ro.observe(root);

    return () => {
      window.removeEventListener('load', refresh);
      clearTimeout(t);
      window.clearTimeout(refreshTimer);
      ro.disconnect();
      stopReveal();
      stopSwipe();
    };
  }, []);

  // Shrinking hero: over the first stretch of scrolling the whole hero eases down to ~93 % (97 % on phones) with
  // 24 px corners, so the blue section behind it shows around the edges and the white → blue hand-off reads as
  // one motion. Only transform and border-radius change (no layout shift); scrub 0.5 s keeps it glued to the scroll.
  useEffect(() => {
    const hero = containerRef.current?.querySelector<HTMLElement>('.hero-section');
    // like the reveals above, not gated by prefers-reduced-motion (product decision): it is a slow, scroll-linked scale
    if (!hero) return;
    const mm = gsap.matchMedia();
    mm.add({ phone: '(max-width: 640px)', wide: '(min-width: 641px)' }, (c) => {
      const phone = Boolean(c.conditions?.phone);
      gsap.fromTo(
        hero,
        { scale: 1, borderRadius: 0 },
        {
          scale: phone ? 0.97 : 0.93,
          borderRadius: phone ? 18 : 24,
          ease: 'none',
          force3D: true,
          scrollTrigger: {
            trigger: hero,
            start: 0,
            // finished when ~60 % of the hero has scrolled away
            end: () => hero.offsetTop + hero.offsetHeight * 0.6,
            scrub: 0.5,
            invalidateOnRefresh: true,
            // while the hero is shrinking or growing back, pause the live effects so every frame goes to the scale
            onUpdate: () => pulseScrollCalm(),
          },
        },
      );
    });
    // also straight from the scroll event, so the effects are already paused on the very first frame of a scroll
    // (the trigger's own update runs a frame later)
    let heroEnd = hero.offsetTop + hero.offsetHeight * 0.6;
    const measure = () => {
      heroEnd = hero.offsetTop + hero.offsetHeight * 0.6;
    };
    const onScroll = () => {
      if (window.scrollY < heroEnd + 60) pulseScrollCalm();
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', measure);
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', measure);
      mm.revert();
      endScrollCalm();
    };
  }, []);

  const { resolvedTheme } = useTheme();
  return (
    <div ref={containerRef} className="landing-page">
      {/* Global fixed background — visible in all whitespace below the hero */}
      <div className="landing-waves-fixed" aria-hidden="true">
        {LANDING_BACKGROUND === 'shaderWaves' ? (
          <ShaderWaves speed={0.3} drift={0.4} colors={resolvedTheme === 'dark' ? JAAGO_WAVE_COLORS_NIGHT : JAAGO_WAVE_COLORS} />
        ) : LANDING_BACKGROUND === 'oceanic' ? (
          <OceanicDrift tone="light" speed={1} opacity={0.9} grain={0.14} resolution={0.5} />
        ) : (
          <GradientWaves
            horizonColor="#2563eb"
            waveColor="#06b6d4"
            crestColor="#9ffff7"
            backgroundColor="transparent"
            lightMode={true}
            speed={0.35}
            amplitude={2.4}
            waveScale={0.6}
            waveRatio={0.9}
            swell={30}
            turbulence={18}
            relief={0.8}
            lightAngle={120}
            tilt={64}
            zoom={1}
            height={5.5}
            fogDepth={16}
            brightness={1.05}
            opacity={0.65}
            grain={0.08}
            quality="medium"
            mouseInteraction={true}
            mouseStrength={0.5}
            parallaxStrength={0.4}
            swellOnClick={true}
            intro={true}
            paused={false}
          />
        )}
      </div>

      <PublicNavbar />
      <ScrollTrail />
      <SOSMarquee />
      <HeroSection />

      {/* Non-Hero Page Elements: Our Impact ticker shifted to top below hero */}
      <div className="landing-below-hero-content">
        <CompactOurImpact />
        <JaagoInAction />
        <WhatIsJaago />
        <CommunitySpotlight />
        <ActiveMissions />
        <HallOfFame />
        <SubmissionGallery />
        <PledgeDonate />
        <CTAFooter />
      </div>
    </div>
  );
}
