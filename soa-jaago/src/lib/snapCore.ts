// Snapping charts — the shared part (no React): timing constants, the easing curve and the site-wide observer.
// Bars and meters grow quickly when they first come into view and settle with a tiny overshoot (ease-out-back,
// 0.6 s, 50 ms between bars). One IntersectionObserver + one MutationObserver serve the whole site; the motion is
// CSS (src/styles/snap.css), so the main thread only flips a class. The count-up number is SnapNumber (snap.tsx).
/** Containers whose bars snap in. Add a selector here (and its bar rule in snap.css) to opt a new chart in. */
const SNAP_CONTAINERS = ['.mdx-meter', '.pillar-filters-list', '.gl-podium', '.gl-list', '[data-snap]'].join(', ');
/** The bars inside a container that get a stagger index (a meter is its own single bar). */
const SNAP_ITEMS = '.pillar-filter, .gl-step, .gl-list > li, [data-snap-item]';

export const SNAP_MS = 600;
export const SNAP_STAGGER_MS = 50;
const BACK = 1.4; // overshoot strength of the ease-out-back curve

export const easeOutBack = (t: number) => 1 + (BACK + 1) * Math.pow(t - 1, 3) + BACK * Math.pow(t - 1, 2);

let installed = false;

/** Call once on the client (app/providers.tsx). Safe to call again; it only installs once. */
export function installSnap() {
  if (installed || typeof window === 'undefined' || typeof IntersectionObserver === 'undefined') return;
  installed = true;
  // Not gated by prefers-reduced-motion, like the landing reveals (product decision): the snap is short (≤ 1 s).
  document.documentElement.classList.add('snap-ready');

  const io = new IntersectionObserver(
    (entries) => {
      let batch = 0;
      for (const e of entries) {
        if (!e.isIntersecting) continue;
        const el = e.target as HTMLElement;
        io.unobserve(el);
        // containers that arrive together start one after another; their own bars stagger inside
        el.style.setProperty('--snap-i', String(batch++));
        el.querySelectorAll<HTMLElement>(SNAP_ITEMS).forEach((item, i) => item.style.setProperty('--snap-i', String(i)));
        el.classList.add('is-snapped');
      }
    },
    { threshold: 0.25 },
  );

  const bind = () => {
    document.querySelectorAll<HTMLElement>(SNAP_CONTAINERS).forEach((el) => {
      if (el.dataset.snapBound) return;
      el.dataset.snapBound = '1';
      io.observe(el);
    });
  };
  bind();
  // charts mount later (lazy sections, tab switches, route changes): re-scan at most once per frame
  let queued = false;
  new MutationObserver(() => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => {
      queued = false;
      bind();
    });
  }).observe(document.body, { childList: true, subtree: true });
}

