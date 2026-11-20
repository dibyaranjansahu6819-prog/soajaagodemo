// /about — statically rendered at build time (SSG). Server Component: metadata only;
// the page itself is the existing client component, pre-rendered to HTML and hydrated in the browser.
import type { Metadata } from 'next';
import AboutPage from '../../src/pages/AboutPage';

export const metadata: Metadata = {
  title: 'Our Story',
  description: 'How SOA JAAGO started, the people behind it and the communities it serves.',
  alternates: { canonical: '/about' },
  openGraph: { url: '/about', title: 'Our Story · SOA JAAGO' },
};

export default function Page() {
  return <AboutPage />;
}
