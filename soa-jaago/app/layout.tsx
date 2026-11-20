// Root layout (Server Component). Renders the <html> shell, metadata, viewport, fonts and the
// pre-paint theme script; everything interactive lives below in client components.
import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import Providers from './providers';
import { fontVariables } from './fonts';
import { SITE_NAME, SITE_URL } from './site';
import '../src/styles/globals.css';

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: 'SOA JAAGO — People · Planet · Community', template: '%s · SOA JAAGO' },
  description:
    'SOA JAAGO is the student volunteer movement of Siksha ’O’ Anusandhan, Bhubaneswar: teaching drives, plantation, health camps, blood donation and community action across Odisha.',
  applicationName: SITE_NAME,
  icons: { icon: '/images/jaago-logo.png' },
  openGraph: {
    type: 'website',
    siteName: SITE_NAME,
    locale: 'en_IN',
    images: [{ url: '/images/jaago-logo.png', alt: 'SOA JAAGO' }],
  },
  twitter: { card: 'summary' },
};

// Real devices get the mobile layout automatically: the viewport meta makes CSS media queries
// see the device width. There is no JavaScript "mobile mode".
export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  colorScheme: 'light dark',
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#ffffff' },
    { media: '(prefers-color-scheme: dark)', color: '#0b1220' },
  ],
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    // the theme class is set by /theme-init.js before React hydrates, hence suppressHydrationWarning
    <html lang="en" className={fontVariables} suppressHydrationWarning>
      <head>
        {/* applies the saved / system theme before first paint (same-origin file: CSP needs only script-src 'self') */}
        <script src="/theme-init.js" />
      </head>
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
