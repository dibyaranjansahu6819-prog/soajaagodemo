"use client";

import { useEffect, useLayoutEffect, useRef } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

gsap.registerPlugin(ScrollTrigger);

// Avoid useLayoutEffect's server-render warning while retaining its
// pre-paint behaviour in the browser.
const useIsomorphicLayoutEffect =
  typeof window !== "undefined" ? useLayoutEffect : useEffect;

/**
 * Reveal cards with a springy wobble when their containing section enters view.
 * Attach the returned ref to the section/grid wrapping the cards.
 *
 * @param {Object} options
 * @param {string} [options.selector=".mission-card"] Selector scoped to the ref.
 * @param {string} [options.start="top 82%"] ScrollTrigger start position.
 * @param {number} [options.duration=0.8] Animation duration in seconds.
 * @param {number} [options.stagger=0.15] Delay between cards in seconds.
 * @param {number} [options.maxRotation=15] Maximum absolute initial rotation in degrees.
 * @param {boolean} [options.enabled=true] Set false to disable the reveal.
 * @returns {import("react").RefObject<HTMLElement>} Ref for the card section/grid.
 */
export function useWobbleCardEnter({
  selector = ".mission-card",
  start = "top 82%",
  duration = 0.8,
  stagger = 0.15,
  maxRotation = 15,
  enabled = true,
} = {}) {
  const scopeRef = useRef(null);

  useIsomorphicLayoutEffect(() => {
    const scope = scopeRef.current;
    if (!scope || !enabled) return undefined;

    const cards = Array.from(scope.querySelectorAll(selector));
    if (cards.length === 0) return undefined;

    const reduceMotion = window.matchMedia?.(
      "(prefers-reduced-motion: reduce)"
    ).matches;
    if (reduceMotion) return undefined;

    const rotation = Math.max(0, Math.abs(Number(maxRotation) || 0));

    const context = gsap.context(() => {
      gsap.from(cards, {
        opacity: 0,
        y: 50,
        rotation: () => gsap.utils.random(-rotation, rotation),
        transformOrigin: "50% 50%",
        duration,
        stagger,
        ease: "elastic.out(1, 0.5)",
        clearProps: "transform,opacity",
        scrollTrigger: {
          trigger: scope,
          start,
          once: true,
          // Keep this false in production. Set true temporarily when debugging.
          markers: false,
        },
      });
    }, scope);

    return () => context.revert();
  }, [selector, start, duration, stagger, maxRotation, enabled]);

  return scopeRef;
}

export default useWobbleCardEnter;
