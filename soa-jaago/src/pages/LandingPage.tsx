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

  useEffect(() => {
    const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduceMotion) return;

    const ctx = gsap.context(() => {
      const headingSelector =
        '.jaago-section-heading h2, .jaago-community-title-row h2, .missions-sec .section-title, .hof-title, .sg-driftwall__heading h2, .neo-impact-title, .compact-impact-title, .pd-pledge__title, .pd-donate__heading, [data-word-slide]';

      const root = containerRef.current || document;
      const headings = root.querySelectorAll(headingSelector);

      headings.forEach((heading) => {
        if (heading.querySelector('.jaago-animated-word')) return;

        const originalText = heading.textContent?.trim() || '';
        if (!originalText) return;

        // Split words and wrap in overflow-hidden containers for the word slide effect
        const words = originalText.split(/\s+/);
        heading.setAttribute('aria-label', originalText);
        // Build the spans as DOM nodes (text via textContent) so heading text is never parsed as HTML
        heading.replaceChildren(
          ...words.flatMap((word, i) => {
            const wrap = document.createElement('span');
            wrap.className = 'jaago-word-wrap';
            wrap.setAttribute('aria-hidden', 'true');
            const inner = document.createElement('span');
            inner.className = 'jaago-animated-word';
            inner.textContent = word;
            wrap.appendChild(inner);
            return i ? [document.createTextNode(' '), wrap] : [wrap];
          })
        );

        const wordSpans = heading.querySelectorAll('.jaago-animated-word');

        gsap.fromTo(
          wordSpans,
          {
            yPercent: 110,
            rotation: 4,
            opacity: 0
          },
          {
            yPercent: 0,
            rotation: 0,
            opacity: 1,
            duration: 0.8,
            stagger: 0.07,
            ease: 'power3.out',
            scrollTrigger: {
              trigger: heading,
              start: 'top 85%',
              once: true
            }
          }
        );
      });
    }, containerRef);

    return () => {
      ctx.revert();
    };
  }, []);

  // Fade Up on Scroll — every landing section except the Submission Gallery and the CTA/footer.
  // Each block fades in and rises 40px over 2s when its top reaches 80% of the viewport.
  // Cards sharing a row are staggered left → right.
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

    const ctx = gsap.context(() => {
      gsap.utils.toArray<HTMLElement>(selectors.join(', '), root).forEach((el) => {
        const siblings = el.parentElement ? Array.from(el.parentElement.children) : [];
        const delay = Math.max(0, siblings.indexOf(el)) * 0.15;
        gsap.from(el, {
          opacity: 0,
          y: 40,
          duration: 2,
          delay,
          ease: 'power3.out',
          clearProps: 'opacity,transform',
          scrollTrigger: { trigger: el, start: 'top 80%', once: true }
        });
      });
    }, root);

    // Images / map tiles shift layout after load — recompute trigger positions
    const refresh = () => ScrollTrigger.refresh();
    window.addEventListener('load', refresh);
    const t = setTimeout(refresh, 1200);

    return () => {
      window.removeEventListener('load', refresh);
      clearTimeout(t);
      ctx.revert();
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
