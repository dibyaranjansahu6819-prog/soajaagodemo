import { useEffect } from 'react';
import type { RefObject } from 'react';
import { applyTilt, resetTilt } from '../../lib/tilt';

const REVEAL = '.mdp-card, .mdp-stat, .mdp-figure, .mdp-tile, .mdp-ready';
/** Cards that tilt toward the pointer (small, edge-weighted angles — calm in the centre). */
const TILT = '.mdp-welcome, .mdp-tile, .mdp-stat, .mdp-mission, .mdp-event, .mdp-skill, .tr-card, .ta-card, .mdp-path, .mdx-idcard';

/**
 * Dashboard-wide polish, applied to the current tab's <main>:
 * - cards rise in as they scroll into view (once each),
 * - a soft spotlight follows the pointer across cards, and cards tilt gently toward it (mouse only),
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
    root.querySelectorAll<HTMLElement>(TILT).forEach((el) => el.classList.add('fx-tiltable'));
    // tabs render some content later (embedded lists, filters) — pick those up too
    const mo = new MutationObserver(() => {
      watch();
      root.querySelectorAll<HTMLElement>(TILT).forEach((el) => el.classList.add('fx-tiltable'));
    });
    mo.observe(root, { childList: true, subtree: true });

    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let tilted: HTMLElement | null = null;
    const release = () => {
      if (!tilted) return;
      resetTilt(tilted);
      tilted.classList.remove('is-tilting');
      tilted = null;
    };
    const onMove = (ev: PointerEvent) => {
      const target = ev.target as Element | null;
      const card = target?.closest?.('.mdp-card, .mdp-stat, .mdp-tile') as HTMLElement | null;
      if (card) {
        const r = card.getBoundingClientRect();
        card.style.setProperty('--mx', `${ev.clientX - r.left}px`);
        card.style.setProperty('--my', `${ev.clientY - r.top}px`);
      }
      if (ev.pointerType !== 'mouse') return;
      const tiltEl = target?.closest?.(TILT) as HTMLElement | null;
      if (tiltEl !== tilted) release();
      if (!tiltEl) return;
      // big cards can ask for less tilt with data-tilt-max
      const max = Number(tiltEl.dataset.tiltMax) || 5;
      applyTilt(tiltEl, ev.clientX, ev.clientY, calm ? max / 2 : max);
      tiltEl.classList.add('is-tilting');
      tilted = tiltEl;
    };
    root.addEventListener('pointermove', onMove, { passive: true });
    root.addEventListener('pointerleave', release);
    return () => {
      io.disconnect();
      mo.disconnect();
      root.removeEventListener('pointermove', onMove);
      root.removeEventListener('pointerleave', release);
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
