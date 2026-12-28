/**
 * Mobile swipe rows. On phones, a grid of cards becomes one horizontal row: one card fills the screen with a sliver
 * of the next showing, the reader swipes through the rest, and dots under the row show where they are.
 *
 * The scrolling is the browser's own (CSS scroll-snap, styles/mobileSwipe.css): it follows the finger 1:1 on the
 * compositor, a quick flick travels as far and as fast as the flick, and it settles on the nearest card. JavaScript
 * only adds the class and keeps the dots in step (one passive scroll listener per row, at most once per frame).
 * Above the breakpoint nothing changes: the grids keep their desktop layouts.
 */
const MQ = '(max-width: 640px)';

type Row = { track: HTMLElement; dots: HTMLElement; mo: MutationObserver; onScroll: () => void; raf: number };

function cards(track: HTMLElement) {
  return Array.from(track.children).filter(
    (c): c is HTMLElement => c instanceof HTMLElement && !c.classList.contains('m-swipe-dots') && c.offsetParent !== null,
  );
}

function enhance(track: HTMLElement): Row {
  track.classList.add('m-swipe');
  track.setAttribute('data-swipe-track', '');
  const dots = document.createElement('div');
  dots.className = 'm-swipe-dots';
  dots.setAttribute('aria-hidden', 'true');
  track.after(dots);

  const row: Row = { track, dots, mo: new MutationObserver(() => build()), onScroll: () => {}, raf: 0 };

  const active = () => {
    const list = cards(track);
    const mid = track.scrollLeft + track.clientWidth / 2;
    let best = 0;
    let bestDist = Infinity;
    list.forEach((c, i) => {
      const d = Math.abs(c.offsetLeft + c.offsetWidth / 2 - mid);
      if (d < bestDist) {
        bestDist = d;
        best = i;
      }
    });
    Array.from(dots.children).forEach((d, i) => d.classList.toggle('is-active', i === best));
  };
  const build = () => {
    const n = cards(track).length;
    dots.hidden = n < 2;
    if (dots.children.length !== n) {
      dots.replaceChildren(
        ...Array.from({ length: n }, (_, i) => {
          const b = document.createElement('button');
          b.type = 'button';
          b.tabIndex = -1;
          b.setAttribute('data-no-squash', '');
          b.addEventListener('click', () => {
            const c = cards(track)[i];
            if (c) track.scrollTo({ left: c.offsetLeft - (track.clientWidth - c.offsetWidth) / 2, behavior: 'smooth' });
          });
          return b;
        }),
      );
    }
    active();
  };
  row.onScroll = () => {
    if (row.raf) return;
    row.raf = requestAnimationFrame(() => {
      row.raf = 0;
      active();
    });
  };
  track.addEventListener('scroll', row.onScroll, { passive: true });
  row.mo.observe(track, { childList: true });
  build();
  return row;
}

function restore(row: Row) {
  row.track.classList.remove('m-swipe');
  row.track.removeAttribute('data-swipe-track');
  row.track.removeEventListener('scroll', row.onScroll);
  cancelAnimationFrame(row.raf);
  row.mo.disconnect();
  row.dots.remove();
}

/** Turn every element matching `selector` inside `root` into a swipe row on phones. Returns the cleanup. */
export function installMobileSwipe(root: HTMLElement, selector: string): () => void {
  const mq = window.matchMedia(MQ);
  const rows = new Map<HTMLElement, Row>();
  const scan = () => {
    if (!mq.matches) return;
    root.querySelectorAll<HTMLElement>(selector).forEach((t) => {
      if (!rows.has(t)) rows.set(t, enhance(t));
    });
    // a row whose element was removed (tab switched, data reloaded)
    for (const [t, row] of rows) {
      if (!t.isConnected) {
        restore(row);
        rows.delete(t);
      }
    }
  };
  const clear = () => {
    rows.forEach(restore);
    rows.clear();
  };
  const onChange = () => (mq.matches ? scan() : clear());
  mq.addEventListener('change', onChange);

  // sections mount and swap their grids later (data, tabs): look again, at most once per frame
  let raf = 0;
  const mo = new MutationObserver(() => {
    if (!raf && mq.matches)
      raf = requestAnimationFrame(() => {
        raf = 0;
        scan();
      });
  });
  mo.observe(root, { childList: true, subtree: true });
  scan();

  return () => {
    mq.removeEventListener('change', onChange);
    mo.disconnect();
    cancelAnimationFrame(raf);
    clear();
  };
}
