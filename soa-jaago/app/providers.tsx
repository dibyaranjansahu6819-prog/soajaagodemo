'use client';
// Client-side providers shared by every route: theme (next-themes), app state, the
// scroll-to-top-on-navigation behaviour from the old SPA and the page-view counter.
import { useEffect, type ReactNode } from 'react';
import { usePathname } from 'next/navigation';
import { ThemeProvider } from 'next-themes';
import { AppProvider } from '../src/context/AppContext';
import { apiPost } from '../src/lib/api';
import { installSnap } from '../src/lib/snapCore';
import { installWindUp } from '../src/lib/windup';
import '../src/styles/snap.css';
import '../src/styles/reveal.css';
import '../src/styles/mobileSwipe.css';
import RouteProgress from '../src/components/ui/RouteProgress';

/** Pages the backend counts (apps/content/tracking.py); the counter stores a per-page, per-day number only. */
const TRACKED: Record<string, string> = {
  '/': 'home',
  '/events': 'events',
  '/missions': 'missions',
  '/community': 'community',
  '/donate': 'donate',
  '/gallery': 'gallery',
  '/videos': 'videos',
  '/legends': 'legends',
  '/about': 'about',
  '/why-jaago': 'why',
};

/** Every new page opens at the top and with the site navbar visible again
 *  (Jaago Voices hides it while you scroll its feed). */
function RouteEffects() {
  const pathname = usePathname();
  useEffect(() => {
    document.body.classList.remove('nb-chrome-hidden');
    if (!window.location.hash) window.scrollTo(0, 0);
    const route = TRACKED[(pathname ?? '/').replace(/\/+$/, '') || '/'];
    if (route) void apiPost('public/track/', { route }, { anonymous: true }).catch(() => undefined);
  }, [pathname]);
  // site-wide motion helpers, installed once: snapping charts and the wind-up on "join" buttons
  useEffect(() => {
    installSnap();
    installWindUp();
  }, []);
  return null;
}

export default function Providers({ children }: { children: ReactNode }) {
  return (
    // One next-themes provider for the whole site. The first paint is handled by /theme-init.js
    // (same storage key), so next-themes' own inline script is rendered as an inert data block.
    <ThemeProvider
      attribute="class"
      defaultTheme="system"
      enableSystem
      storageKey="jaago_theme"
      themes={['light', 'dark']}
      scriptProps={{ type: 'application/json' }}
    >
      <AppProvider>
        <RouteEffects />
        <RouteProgress />
        {children}
      </AppProvider>
    </ThemeProvider>
  );
}
