'use client';
// Button press feedback, site-wide. Anticipation on the main "join" actions: on press the button winds up (≈0.97 scale, 1 px back, 120 ms); on
// release it springs forward (overshoot to ≈1.03, then settles, 250 ms). Keyboard Enter / Space get the same.
// One delegated listener for the whole site, the Web Animations API on the independent `scale` / `translate`
// properties (so a button's own hover transform is untouched), and nothing ever waits: the click or navigation
// happens exactly when it normally would.

/** Buttons and links that get the effect: anything marked data-windup, plus these labels. */
const LABEL = /^\s*(join( jaago)? now|join a mission|register( now)?|claim (your |a )?spot|join (the )?waitlist|explore the drive)\b/i;

const WIND: Keyframe[] = [
  { scale: '1', translate: '0 0' },
  { scale: '0.97', translate: '0 1px' },
];
const RELEASE: Keyframe[] = [
  { scale: '0.97', translate: '0 1px' },
  { scale: '1.03', translate: '0 -1px', offset: 0.45 },
  { scale: '1', translate: '0 0' },
];

// Squash & stretch for every other button: pressing squashes it (wider, shorter, like something soft being
// pushed), releasing stretches it up past its shape and lets it settle. Real buttons and button-styled links only,
// and never anything large (cards that act as buttons keep still).
const SQUASH: Keyframe[] = [
  { scale: '1 1' },
  { scale: '1.05 0.92' },
];
const STRETCH: Keyframe[] = [
  { scale: '1.05 0.92' },
  { scale: '0.96 1.06', offset: 0.4 },
  { scale: '1.01 0.99', offset: 0.75 },
  { scale: '1 1' },
];
const SQUASHABLE = 'button, [role="button"], a[class*="btn"], a[class*="button"], a[class*="cta"], [data-squash]';
const MAX_SQUASH_WIDTH = 360;

let installed = false;

type Kind = 'windup' | 'squash';

function target(node: EventTarget | null): [HTMLElement, Kind] | null {
  const el = (node as Element | null)?.closest?.('a, button, [role="button"], [data-squash]') as HTMLElement | null;
  if (!el || (el as HTMLButtonElement).disabled || el.getAttribute('aria-disabled') === 'true') return null;
  if (el.hasAttribute('data-windup') || LABEL.test(el.textContent ?? '')) return [el, 'windup'];
  if (el.hasAttribute('data-no-squash') || !el.matches(SQUASHABLE)) return null;
  return el.offsetWidth <= MAX_SQUASH_WIDTH && el.offsetHeight <= 120 ? [el, 'squash'] : null;
}

export function installWindUp() {
  if (installed || typeof window === 'undefined' || typeof Element === 'undefined' || !('animate' in Element.prototype)) return;
  installed = true;
  // not gated by prefers-reduced-motion (product decision, as on the landing page): it is a 0.4 s press feedback

  const wound = new WeakMap<HTMLElement, Animation>();
  let active: HTMLElement | null = null;
  let activeKind: Kind = 'windup';

  const windUp = ([el, kind]: [HTMLElement, Kind]) => {
    wound.get(el)?.cancel();
    wound.set(
      el,
      kind === 'windup'
        ? el.animate(WIND, { duration: 120, easing: 'cubic-bezier(0.4, 0, 0.6, 1)', fill: 'forwards' })
        : el.animate(SQUASH, { duration: 110, easing: 'cubic-bezier(0.4, 0, 0.6, 1)', fill: 'forwards' }),
    );
    active = el;
    activeKind = kind;
  };
  const release = () => {
    const el = active;
    if (!el) return;
    active = null;
    wound.get(el)?.cancel();
    wound.delete(el);
    if (activeKind === 'windup') el.animate(RELEASE, { duration: 250, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)' });
    else el.animate(STRETCH, { duration: 360, easing: 'cubic-bezier(0.2, 0.8, 0.2, 1)' });
  };

  document.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    const hit = target(e.target);
    if (hit) windUp(hit);
  }, { passive: true });
  document.addEventListener('pointerup', release, { passive: true });
  document.addEventListener('pointercancel', release, { passive: true });
  // dragging off the button lets it spring back without clicking
  document.addEventListener('pointerout', (e) => {
    if (active && e.target === active && !active.contains(e.relatedTarget as Node | null)) release();
  }, { passive: true });

  document.addEventListener('keydown', (e) => {
    if (e.repeat || (e.key !== 'Enter' && e.key !== ' ')) return;
    const hit = target(e.target);
    if (hit) windUp(hit);
  });
  document.addEventListener('keyup', (e) => {
    if (e.key === 'Enter' || e.key === ' ') release();
  });
  // Enter on a link navigates on keydown; if focus moves away before keyup, settle anyway
  window.addEventListener('blur', release);
}
