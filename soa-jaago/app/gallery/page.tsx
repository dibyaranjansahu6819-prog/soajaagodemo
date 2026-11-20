// /gallery — statically rendered at build time (SSG). Server Component: metadata only;
// the page itself is the existing client component, pre-rendered to HTML and hydrated in the browser.
import type { Metadata } from 'next';
import GalleryPage from '../../src/pages/GalleryPage';

export const metadata: Metadata = {
  title: 'Gallery',
  description: 'Photos from SOA JAAGO drives and events.',
  alternates: { canonical: '/gallery' },
  openGraph: { url: '/gallery', title: 'Gallery · SOA JAAGO' },
};

export default function Page() {
  return <GalleryPage />;
}
