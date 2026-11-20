// /community — statically rendered at build time (SSG). Server Component: metadata only;
// the page itself is the existing client component, pre-rendered to HTML and hydrated in the browser.
import type { Metadata } from 'next';
import CommunityPage from '../../src/pages/CommunityPage';

export const metadata: Metadata = {
  title: 'Jaago Voices',
  description: 'Jaago Voices: discussions, polls and official updates from the SOA JAAGO community.',
  alternates: { canonical: '/community' },
  openGraph: { url: '/community', title: 'Jaago Voices · SOA JAAGO' },
};

export default function Page() {
  return <CommunityPage />;
}
