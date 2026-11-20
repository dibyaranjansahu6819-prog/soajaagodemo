// /legends — statically rendered at build time (SSG). Server Component: metadata only;
// the page itself is the existing client component, pre-rendered to HTML and hydrated in the browser.
import type { Metadata } from 'next';
import LegendsPage from '../../src/pages/LegendsPage';

export const metadata: Metadata = {
  title: 'Hall of Fame',
  description: 'The SOA JAAGO honour wall: members recognised for their service.',
  alternates: { canonical: '/legends' },
  openGraph: { url: '/legends', title: 'Hall of Fame · SOA JAAGO' },
};

export default function Page() {
  return <LegendsPage />;
}
