import { useEffect, useRef } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

gsap.registerPlugin(ScrollTrigger);

export interface WobbleOptions {
  selector?: string;
  start?: string;
  duration?: number;
  stagger?: number;
  maxRotation?: number;
  enabled?: boolean;
}

export function useWobbleCardEnter({
  selector = '.missions-sec__card',
  start = 'top 82%',
  duration = 0.8,
  stagger = 0.15,
  maxRotation = 12,
  enabled = true,
}: WobbleOptions = {}) {
  const scopeRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const scope = scopeRef.current;
    if (!scope || !enabled) return;

    const cards = Array.from(scope.querySelectorAll(selector));
    if (cards.length === 0) return;

    const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduceMotion) return;

    const rotation = Math.max(0, Math.abs(Number(maxRotation) || 0));

    const ctx = gsap.context(() => {
      gsap.from(cards, {
        opacity: 0,
        y: 50,
        rotation: () => gsap.utils.random(-rotation, rotation),
        transformOrigin: '50% 50%',
        duration,
        stagger,
        ease: 'elastic.out(1, 0.5)',
        clearProps: 'transform,opacity',
        scrollTrigger: {
          trigger: scope,
          start,
          once: true,
          markers: false,
        },
      });
    }, scope);

    return () => ctx.revert();
  }, [selector, start, duration, stagger, maxRotation, enabled]);

  return scopeRef;
}

export default useWobbleCardEnter;
