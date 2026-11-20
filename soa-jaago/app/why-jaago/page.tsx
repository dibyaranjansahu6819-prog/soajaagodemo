// /why-jaago — statically rendered at build time (SSG). Server Component: metadata only;
// the page itself is the existing client component, pre-rendered to HTML and hydrated in the browser.
import type { Metadata } from 'next';
import WhyJaagoPage from '../../src/pages/WhyJaagoPage';

export const metadata: Metadata = {
  title: 'Why JAAGO?',
  description: 'Why students join SOA JAAGO: verified hours, semester badges, skills and real impact.',
  alternates: { canonical: '/why-jaago' },
  openGraph: { url: '/why-jaago', title: 'Why JAAGO? · SOA JAAGO' },
};

export default function Page() {
  return <WhyJaagoPage />;
}
