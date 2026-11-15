import { useEffect, useLayoutEffect, useState } from 'react';
import type { RefObject } from 'react';

const REVEAL = '.mdp-card, .mdp-stat, .mdp-tile, .mdp-ready';

/**
 * Dashboard-wide polish, applied to the current tab's <main>:
 * - cards rise in as they scroll into view (once each),
 * - a soft spotlight follows the pointer across cards,
 * - the top bar gains a shadow once the page scrolls.
 * Only CSS classes and custom properties are touched — no markup is injected.
 */
export function useDashboardFx(main: RefObject<HTMLElement | null>, top: RefObject<HTMLElement | null>, key: string) {
  useEffect(() => {
    const root = main.current;
    if (!root) return;
    const io = new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (e.isIntersecting) {
            e.target.classList.add('is-in');
            io.unobserve(e.target);
          }
        }
      },
      { rootMargin: '0px 0px -8% 0px', threshold: 0.06 }
    );
    const seen = new WeakSet<Element>();
    const watch = () => {
      root.querySelectorAll<HTMLElement>(REVEAL).forEach((el, i) => {
        if (el.classList.contains('is-in') || seen.has(el)) return;
        seen.add(el);
        el.classList.add('fx-reveal');
        el.style.setProperty('--fx-i', String(i % 6));
        io.observe(el);
      });
    };
    watch();
    // tabs render some content later (embedded lists, filters) — pick those up too
    const mo = new MutationObserver(watch);
    mo.observe(root, { childList: true, subtree: true });

    const onMove = (ev: PointerEvent) => {
      const card = (ev.target as Element | null)?.closest?.('.mdp-card, .mdp-stat, .mdp-tile') as HTMLElement | null;
      if (!card) return;
      const r = card.getBoundingClientRect();
      card.style.setProperty('--mx', `${ev.clientX - r.left}px`);
      card.style.setProperty('--my', `${ev.clientY - r.top}px`);
    };
    root.addEventListener('pointermove', onMove, { passive: true });
    return () => {
      io.disconnect();
      mo.disconnect();
      root.removeEventListener('pointermove', onMove);
    };
  }, [main, key]);

  useEffect(() => {
    const bar = top.current;
    if (!bar) return;
    const onScroll = () => bar.classList.toggle('is-scrolled', window.scrollY > 8);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [top]);
}

/** Position of the sliding "ink" behind the active tab. */
export function useTabInk(nav: RefObject<HTMLElement | null>, key: string) {
  const [ink, setInk] = useState<{ x: number; w: number; on: boolean }>({ x: 0, w: 0, on: false });
  useLayoutEffect(() => {
    const el = nav.current;
    if (!el) return;
    const measure = () => {
      const btn = el.querySelector<HTMLElement>('.mdx-tab.is-on');
      if (!btn) return setInk((s) => ({ ...s, on: false }));
      setInk({ x: btn.offsetLeft, w: btn.offsetWidth, on: true });
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [nav, key]);
  return ink;
}
