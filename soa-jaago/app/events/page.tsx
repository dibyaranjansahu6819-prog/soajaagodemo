// /events — statically rendered at build time (SSG). Server Component: metadata only;
// the page itself is the existing client component, pre-rendered to HTML and hydrated in the browser.
import type { Metadata } from 'next';
import EventsPage from '../../src/pages/EventsPage';

export const metadata: Metadata = {
  title: 'Events',
  description: 'Live, upcoming and past SOA JAAGO events: teaching drives, plantation, health camps and blood donation across Odisha.',
  alternates: { canonical: '/events' },
  openGraph: { url: '/events', title: 'Events · SOA JAAGO' },
};

export default function Page() {
  return <EventsPage />;
}
