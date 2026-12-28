/**
 * Scroll reveals that stay smooth under load.
 *
 * The motion itself is a CSS transition on opacity + transform (styles/reveal.css), so the browser runs it on the
 * compositor: a busy main thread (data arriving, React rendering, images decoding) cannot make it stutter, which a
 * JavaScript tween would. JavaScript only decides *when*: one IntersectionObserver for the whole page, and elements
 * that enter together are revealed in page order with a short stagger (one class change per element, batched in a
 * single animation frame).
 *
 * Elements that mount later (data loaded, lazy sections) are picked up by a MutationObserver, so nothing pops in
 * un-animated. Headings can be split into words that rise one after another (`words`).
 *
 * Not gated by prefers-reduced-motion: the reveals are part of the page design (product decision); reveal.css
 * only shortens the travel for those users.
 */
export type RevealOptions = {
  /** blocks that fade up */
  blocks?: string;
  /** headings whose words rise one by one */
  words?: string;
  /** ms between elements that enter the screen together */
  stagger?: number;
  /** where on screen the reveal starts. Default: when the element's top reaches ~80 % of the screen height: early
   *  enough that the page never looks empty while scrolling, late enough that the motion is seen (not off the bottom) */
  rootMargin?: string;
};

function splitWords(heading: HTMLElement) {
  if (heading.querySelector('.jaago-animated-word')) return; // already split (React dev mode runs effects twice)
  const text = heading.textContent?.trim();
  if (!text) return;
  heading.setAttribute('aria-label', text);
  heading.replaceChildren(
    ...text.split(/\s+/).flatMap((word, i) => {
      const wrap = document.createElement('span');
      wrap.className = 'jaago-word-wrap';
      wrap.setAttribute('aria-hidden', 'true');
      const inner = document.createElement('span');
      inner.className = 'jaago-animated-word';
      inner.style.setProperty('--wi', String(i));
      inner.textContent = word; // text only, never parsed as HTML
      wrap.appendChild(inner);
      return i ? [document.createTextNode(' '), wrap] : [wrap];
    }),
  );
}

export function installReveal(root: HTMLElement, opts: RevealOptions): () => void {
  if (typeof IntersectionObserver === 'undefined') return () => {};
  const stagger = opts.stagger ?? 90;
  const pending = new Set<HTMLElement>();
  const seen = new WeakSet<Element>();
  let queue: HTMLElement[] = [];
  let raf = 0;

  const flush = () => {
    raf = 0;
    // page order, so a row of cards reveals left → right, top → bottom
    queue.sort((a, b) => (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1));
    queue.forEach((el, i) => {
      el.style.setProperty('--rv-delay', `${Math.min(i, 5) * stagger}ms`);
      el.classList.add('is-revealed');
      // when it has finished, drop the reveal classes entirely: the element is back to its own styles (its own
      // hover transitions work again) and no longer holds a compositor layer
      let finished = false;
      const done = () => {
        if (finished) return;
        finished = true;
        el.removeEventListener('transitionend', onEnd);
        el.classList.remove('rv', 'rv-words', 'is-revealed');
        el.style.removeProperty('--rv-delay');
      };
      // a heading is finished when its last word lands; a block when its own transform does (not a child's)
      const words = el.querySelectorAll('.jaago-animated-word');
      const last = el.classList.contains('rv-words') ? words[words.length - 1] : el;
      const onEnd = (e: TransitionEvent) => {
        if (e.propertyName === 'transform' && e.target === last) done();
      };
      el.addEventListener('transitionend', onEnd);
      window.setTimeout(done, 1100 + Math.min(i, 5) * stagger + words.length * 55 + 1200);
    });
    queue = [];
  };

  const io = new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        if (!e.isIntersecting) continue;
        io.unobserve(e.target);
        pending.delete(e.target as HTMLElement);
        queue.push(e.target as HTMLElement);
        // a phone swipe row (lib/mobileSwipe.ts) reveals as one: its off-screen cards are not left hidden
        const track = (e.target as HTMLElement).closest('[data-swipe-track]');
        if (track) {
          for (const el of pending) {
            if (track.contains(el)) {
              io.unobserve(el);
              pending.delete(el);
              queue.push(el);
            }
          }
        }
      }
      if (queue.length && !raf) raf = requestAnimationFrame(flush);
    },
    { rootMargin: opts.rootMargin ?? '0px 0px -20% 0px', threshold: 0 },
  );

  const register = () => {
    if (opts.words) {
      root.querySelectorAll<HTMLElement>(opts.words).forEach((h) => {
        if (seen.has(h)) return;
        seen.add(h);
        splitWords(h);
        h.classList.add('rv-words');
        pending.add(h);
        io.observe(h);
      });
    }
    if (opts.blocks) {
      root.querySelectorAll<HTMLElement>(opts.blocks).forEach((el) => {
        if (seen.has(el)) return;
        seen.add(el);
        el.classList.add('rv');
        pending.add(el);
        io.observe(el);
      });
    }
  };
  register();

  // late content (API data, lazy sections): register it too, at most once per frame
  let mraf = 0;
  const mo = new MutationObserver(() => {
    if (!mraf)
      mraf = requestAnimationFrame(() => {
        mraf = 0;
        register();
      });
  });
  mo.observe(root, { childList: true, subtree: true });

  // the last blocks of a page may never reach the middle of the screen (the page ends first): once the reader is
  // at the bottom, reveal whatever is still waiting on screen
  let sraf = 0;
  const onScroll = () => {
    if (sraf) return;
    sraf = requestAnimationFrame(() => {
      sraf = 0;
      const doc = document.documentElement;
      if (window.scrollY + window.innerHeight < doc.scrollHeight - 8) return;
      for (const el of pending) {
        if (el.getBoundingClientRect().top < window.innerHeight) {
          io.unobserve(el);
          pending.delete(el);
          queue.push(el);
        }
      }
      if (queue.length && !raf) raf = requestAnimationFrame(flush);
    });
  };
  window.addEventListener('scroll', onScroll, { passive: true });

  return () => {
    window.removeEventListener('scroll', onScroll);
    cancelAnimationFrame(sraf);
    io.disconnect();
    mo.disconnect();
    cancelAnimationFrame(raf);
    cancelAnimationFrame(mraf);
  };
}
