// /videos — statically rendered at build time (SSG). Server Component: metadata only;
// the page itself is the existing client component, pre-rendered to HTML and hydrated in the browser.
import type { Metadata } from 'next';
import VideosPage from '../../src/pages/VideosPage';

export const metadata: Metadata = {
  title: 'Videos',
  description: 'Videos from SOA JAAGO drives, talks and campaigns.',
  alternates: { canonical: '/videos' },
  openGraph: { url: '/videos', title: 'Videos · SOA JAAGO' },
};

export default function Page() {
  return <VideosPage />;
}
