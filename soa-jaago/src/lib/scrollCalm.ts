/**
 * Scroll calm: while the landing hero is shrinking (the user is scrolling through its first stretch, up or down),
 * the page's always-running effects pause so the scroll-linked scale gets every frame:
 *  - WebGL loops (ShaderWaves background, ElectricBorder) read isScrollCalm() each frame and stop drawing;
 *  - CSS loops are paused by the `html.is-scroll-calm` class (LandingPage.css).
 * The shrink's ScrollTrigger calls pulseScrollCalm() on every update; calm ends ~350 ms after scrolling stops
 * (after the 0.5 s scrub has mostly settled), and everything continues from where it was.
 */
let calm = false;
let timer = 0;
const listeners = new Set<(calm: boolean) => void>();

export function isScrollCalm(): boolean {
  return calm;
}

function setCalm(next: boolean) {
  if (calm === next) return;
  calm = next;
  document.documentElement.classList.toggle('is-scroll-calm', next);
  listeners.forEach((fn) => fn(next));
}

/** Mark the page as scrolling through the hero; calm ends `holdMs` after the last pulse. */
export function pulseScrollCalm(holdMs = 350) {
  setCalm(true);
  window.clearTimeout(timer);
  timer = window.setTimeout(() => setCalm(false), holdMs);
}

export function endScrollCalm() {
  window.clearTimeout(timer);
  setCalm(false);
}

/** Subscribe to calm changes (e.g. to restart a paused render loop when calm ends). Returns the unsubscribe. */
export function onScrollCalmChange(fn: (calm: boolean) => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
