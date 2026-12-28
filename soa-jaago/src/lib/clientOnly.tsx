// SOA JAAGO — load a heavy, browser-only widget lazily.
//
// `lazyClient(() => import('./Widget'))` returns a component that:
//  • renders only the placeholder on the server and during hydration, so modules that touch
//    `window` at import time (Leaflet, WebGL helpers) never run while pages are pre-rendered;
//  • downloads the widget as its own chunk only in the browser, and with `whenVisible` only once
//    the placeholder is within ~600px of the viewport (below-the-fold maps, 3D, galleries).
// Works the same in the Next.js build and the Vite admin build (plain React.lazy + Suspense).
import { Suspense, lazy, useEffect, useRef, useState, useSyncExternalStore, type ComponentType, type CSSProperties, type ReactNode } from 'react';
import LazyLoader from '../components/ui/LazyLoader';

const noopSubscribe = () => () => {};
/** false on the server and during hydration, true once mounted in the browser */
export const useMounted = () => useSyncExternalStore(noopSubscribe, () => true, () => false);

interface Options {
  /** start loading only when the placeholder nears the viewport */
  whenVisible?: boolean;
  /** start loading once the browser is idle after the page has loaded (above-the-fold decoration) */
  whenIdle?: boolean;
  /** placeholder shown until the widget is ready; size it like the widget to avoid layout shift */
  fallback?: ReactNode;
  /** show the JAAGO loading symbol in the placeholder (it appears only if loading takes a moment) */
  loader?: boolean;
  /** class/style for the default placeholder box */
  placeholderClassName?: string;
  placeholderStyle?: CSSProperties;
}

export function lazyClient<P extends object>(load: () => Promise<{ default: ComponentType<P> }>, opts: Options = {}) {
  const Lazy = lazy(load);
  const placeholder = () =>
    opts.fallback ?? (
      <div className={opts.placeholderClassName} style={opts.placeholderStyle} aria-hidden={opts.loader ? undefined : true}>
        {opts.loader && <LazyLoader />}
      </div>
    );

  function ClientOnly(props: P) {
    const mounted = useMounted();
    const boxRef = useRef<HTMLDivElement>(null);
    const [near, setNear] = useState(!opts.whenVisible && !opts.whenIdle);

    useEffect(() => {
      if (near || !mounted || !opts.whenIdle) return;
      // wait for the page's own start-up work (hydration, GSAP, WebGL) to finish first
      const w = window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number; cancelIdleCallback?: (id: number) => void };
      if (w.requestIdleCallback) {
        const id = w.requestIdleCallback(() => setNear(true), { timeout: 2500 });
        return () => w.cancelIdleCallback?.(id);
      }
      const t = window.setTimeout(() => setNear(true), 1200);
      return () => window.clearTimeout(t);
    }, [near, mounted]);

    useEffect(() => {
      if (near || !mounted || opts.whenIdle) return;
      const el = boxRef.current;
      if (!el || typeof IntersectionObserver === 'undefined') {
        setNear(true);
        return;
      }
      const io = new IntersectionObserver(
        (entries) => {
          if (entries.some((e) => e.isIntersecting)) {
            setNear(true);
            io.disconnect();
          }
        },
        { rootMargin: '600px 0px' },
      );
      io.observe(el);
      return () => io.disconnect();
    }, [near, mounted]);

    if (!mounted || !near) {
      // the observer needs a real element: wrap a custom fallback in a box we can watch
      return opts.fallback ? (
        <div ref={boxRef}>{opts.fallback}</div>
      ) : (
        <div ref={boxRef} className={opts.placeholderClassName} style={opts.placeholderStyle} aria-hidden={opts.loader ? undefined : true}>
          {opts.loader && <LazyLoader />}
        </div>
      );
    }
    return (
      <Suspense fallback={placeholder()}>
        <Lazy {...props} />
      </Suspense>
    );
  }
  return ClientOnly;
}
