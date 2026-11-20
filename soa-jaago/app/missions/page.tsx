// /missions — statically rendered at build time (SSG). Server Component: metadata only;
// the page itself is the existing client component, pre-rendered to HTML and hydrated in the browser.
// Alias route kept from the SPA: same page as /events, so search engines are pointed at /events.
import type { Metadata } from 'next';
import EventsPage from '../../src/pages/EventsPage';

export const metadata: Metadata = {
  title: 'Missions',
  description: 'Upcoming SOA JAAGO missions and volunteer drives.',
  alternates: { canonical: '/events' },
  openGraph: { url: '/events', title: 'Missions · SOA JAAGO' },
};

export default function Page() {
  return <EventsPage />;
}
