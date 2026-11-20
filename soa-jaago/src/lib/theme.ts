// SOA JAAGO — next-themes' useTheme(), made safe for pre-rendered pages.
//
// Public pages are rendered to HTML at build time, when the visitor's theme is unknown. Reading
// `resolvedTheme` during that render and again during hydration gives different answers
// (light on the server, maybe dark in the browser) and React reports a hydration mismatch.
// This hook reports `resolvedTheme`/`theme` as undefined until the page has hydrated, then the
// real value. The page itself is never wrong in the meantime: /theme-init.js sets the html class
// before first paint, and the CSS reads that class. Only inline, JS-chosen colours wait a frame.
import { useTheme as useNextTheme } from 'next-themes';
import { useMounted } from './clientOnly';

export function useTheme() {
  const t = useNextTheme();
  const mounted = useMounted();
  return mounted ? t : { ...t, theme: undefined, resolvedTheme: undefined, systemTheme: undefined };
}
