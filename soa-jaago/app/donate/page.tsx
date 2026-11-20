// /donate — statically rendered at build time (SSG). Server Component: metadata only;
// the page itself is the existing client component, pre-rendered to HTML and hydrated in the browser.
// Alias route kept from the SPA: same page as /, so search engines are pointed at /.
import type { Metadata } from 'next';
import LandingPage from '../../src/pages/LandingPage';

export const metadata: Metadata = {
  title: 'Donate',
  description: 'Pledge or donate to SOA JAAGO drives.',
  alternates: { canonical: '/' },
  openGraph: { url: '/', title: 'Donate · SOA JAAGO' },
};

export default function Page() {
  return <LandingPage />;
}
