'use client';
// SOA JAAGO — react-router-dom → Next.js App Router adapter.
//
// The page components were written for react-router-dom (Vite SPA). Under Next.js the import
// 'react-router-dom' is aliased to this file (next.config.ts + tsconfig.next.json "paths"), so the
// pages keep their code unchanged and navigate with Next's router: real <a href> links with
// prefetching, per-route code splitting and server/static HTML for every public page.
//
// Only the API the site uses is implemented: Link, Navigate, useNavigate, useLocation,
// useParams and useSearchParams. The admin portal is still a Vite app and uses the real
// react-router-dom (the alias only exists in the Next.js build).
import NextLink from 'next/link';
import { useParams as useNextParams, usePathname, useRouter } from 'next/navigation';
import { forwardRef, useCallback, useEffect, useMemo, useSyncExternalStore, type ComponentPropsWithoutRef } from 'react';

type To = string | { pathname?: string; search?: string; hash?: string };
const toHref = (to: To) => (typeof to === 'string' ? to : `${to.pathname ?? ''}${to.search ?? ''}${to.hash ?? ''}`);

/* ───────────── query string as an external store ─────────────
   Next's own useSearchParams() makes a statically rendered page bail out to client-only
   rendering. Reading location.search through useSyncExternalStore keeps the static HTML
   (the server snapshot is empty) and picks up the real query right after hydration. */
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((l) => l());
const subscribe = (l: () => void) => {
  listeners.add(l);
  window.addEventListener('popstate', l);
  return () => {
    listeners.delete(l);
    window.removeEventListener('popstate', l);
  };
};
const getSearch = () => window.location.search;
const getServerSearch = () => '';

function useSearch() {
  const pathname = usePathname();
  const search = useSyncExternalStore(subscribe, getSearch, getServerSearch);
  // Next updates the URL on client navigation without a popstate event: re-read after each route change.
  useEffect(() => notify(), [pathname]);
  return search;
}

/* ───────────── components ───────────── */

export interface LinkProps extends Omit<ComponentPropsWithoutRef<'a'>, 'href'> {
  to: To;
  replace?: boolean;
  /** react-router location state — not supported by Next; accepted and ignored */
  state?: unknown;
}

export const Link = forwardRef<HTMLAnchorElement, LinkProps>(function Link({ to, replace, state: _state, ...rest }, ref) {
  return <NextLink ref={ref} href={toHref(to)} replace={replace} {...rest} />;
});

export function Navigate({ to, replace }: { to: To; replace?: boolean }) {
  const router = useRouter();
  useEffect(() => {
    if (replace) router.replace(toHref(to));
    else router.push(toHref(to));
  }, [router, to, replace]);
  return null;
}

/* ───────────── hooks ───────────── */

export interface NavigateOptions {
  replace?: boolean;
  state?: unknown;
}

export function useNavigate() {
  const router = useRouter();
  return useCallback(
    (to: To | number, opts?: NavigateOptions) => {
      if (typeof to === 'number') {
        if (to < 0) router.back();
        else router.forward();
        return;
      }
      if (opts?.replace) router.replace(toHref(to));
      else router.push(toHref(to));
    },
    [router],
  );
}

export function useLocation() {
  const pathname = usePathname() ?? '/';
  const search = useSearch();
  return useMemo(() => ({ pathname, search, hash: '', state: null as unknown, key: `${pathname}${search}` }), [pathname, search]);
}

export function useParams<T extends Record<string, string | undefined> = Record<string, string | undefined>>(): T {
  return (useNextParams() ?? {}) as unknown as T;
}

type SearchInit = string | Record<string, string> | URLSearchParams | [string, string][];

export function useSearchParams(): [URLSearchParams, (next: SearchInit, opts?: NavigateOptions) => void] {
  const router = useRouter();
  const pathname = usePathname() ?? '/';
  const search = useSearch();
  const params = useMemo(() => new URLSearchParams(search), [search]);
  const setParams = useCallback(
    (next: SearchInit, opts?: NavigateOptions) => {
      const qs = new URLSearchParams(next as ConstructorParameters<typeof URLSearchParams>[0]).toString();
      const href = qs ? `${pathname}?${qs}` : pathname;
      if (opts?.replace) router.replace(href, { scroll: false });
      else router.push(href, { scroll: false });
      // the URL changes on the next tick; refresh readers once it has
      window.setTimeout(notify, 0);
    },
    [router, pathname],
  );
  return [params, setParams];
}
