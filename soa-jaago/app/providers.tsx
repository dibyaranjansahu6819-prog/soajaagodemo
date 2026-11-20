'use client';
// Client-side providers shared by every route: theme (next-themes), app state, the
// scroll-to-top-on-navigation behaviour from the old SPA and the demo badge.
import { useEffect, type ReactNode } from 'react';
import dynamic from 'next/dynamic';
import { usePathname } from 'next/navigation';
import { ThemeProvider } from 'next-themes';
import { AppProvider } from '../src/context/AppContext';

// Development-only device preview (never part of the production bundle: the condition is a
// build-time constant, so the import is removed from production builds).
const DevicePreview = process.env.NODE_ENV === 'development' ? dynamic(() => import('../src/dev/DevicePreview'), { ssr: false }) : null;

/** Every new page opens at the top and with the site navbar visible again
 *  (Jaago Voices hides it while you scroll its feed). */
function RouteEffects() {
  const pathname = usePathname();
  useEffect(() => {
    document.body.classList.remove('nb-chrome-hidden');
    if (!window.location.hash) window.scrollTo(0, 0);
  }, [pathname]);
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
        {children}
        <div className="demo-banner">🔬 Demo Mode</div>
        {DevicePreview && <DevicePreview />}
      </AppProvider>
    </ThemeProvider>
  );
}
