// / — statically rendered at build time (SSG). Server Component: metadata only;
// the page itself is the existing client component, pre-rendered to HTML and hydrated in the browser.
import type { Metadata } from 'next';
import LandingPage from '../src/pages/LandingPage';

export const metadata: Metadata = {
  description: 'SOA JAAGO is the student volunteer movement of Siksha ’O’ Anusandhan, Bhubaneswar: live drives, missions, the honour wall and ways to pledge or donate.',
  alternates: { canonical: '/' },
  openGraph: { url: '/' },
};

export default function Page() {
  return <LandingPage />;
}
