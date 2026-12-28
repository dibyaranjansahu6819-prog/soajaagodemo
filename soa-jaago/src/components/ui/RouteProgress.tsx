'use client';
import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import LazyLoader from './LazyLoader';
import './RouteProgress.css';

/**
 * RouteProgress: on a slow connection, a page change can take a moment while its code downloads. If it takes longer
 * than 250 ms, a thin blue bar runs along the top and the JAAGO loading symbol shows in the corner, so a click never
 * feels ignored. On a fast connection nothing appears at all. Transform/opacity only.
 */
export default function RouteProgress() {
  const pathname = usePathname();
  const [pending, setPending] = useState(false);
  const [show, setShow] = useState(false);

  // a click on an internal link to another page starts the wait
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.('a[href]') as HTMLAnchorElement | null;
      if (!a || a.target === '_blank' || a.hasAttribute('download')) return;
      const url = new URL(a.href, window.location.href);
      if (url.origin !== window.location.origin || url.pathname === window.location.pathname) return;
      setPending(true);
    };
    document.addEventListener('click', onClick, true);
    return () => document.removeEventListener('click', onClick, true);
  }, []);

  // the new page has arrived
  useEffect(() => {
    setPending(false);
    setShow(false);
  }, [pathname]);

  // show only if the wait is noticeable; give up after 12 s (e.g. the link was intercepted)
  useEffect(() => {
    if (!pending) return;
    const t = window.setTimeout(() => setShow(true), 250);
    const stop = window.setTimeout(() => {
      setPending(false);
      setShow(false);
    }, 12000);
    return () => {
      window.clearTimeout(t);
      window.clearTimeout(stop);
    };
  }, [pending]);

  if (!show) return null;
  return (
    <div className="route-progress" aria-hidden="false">
      <span className="route-progress__bar" />
      <span className="route-progress__badge">
        <LazyLoader inline label="Opening page…" />
      </span>
    </div>
  );
}
