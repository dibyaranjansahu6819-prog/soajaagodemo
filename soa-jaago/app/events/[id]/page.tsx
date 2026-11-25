// /events/[id] — one static HTML page per event known at build time (fetched from the public API by
// generateStaticParams), plus the shared "_" page. EventDetailPage reads the real id from the address, so an
// event created after the build still opens when the host rewrites /events/* to /events/_/ (see public/_redirects).
import type { Metadata } from 'next';
import EventDetailPage from '../../../src/pages/EventDetailPage';
import { buildEvents } from '../../build-data';

export const dynamicParams = false;

export async function generateStaticParams() {
  const events = await buildEvents();
  return [{ id: '_' }, ...events.map((e) => ({ id: String(e.id) }))];
}

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const event = (await buildEvents()).find((e) => String(e.id) === id);
  if (!event) return { title: 'Event', robots: { index: false } };
  return {
    title: event.title,
    description: `${event.title} — ${event.venue}. Join SOA JAAGO volunteers on ${event.date}.`,
    alternates: { canonical: `/events/${id}` },
    openGraph: { url: `/events/${id}`, title: `${event.title} · SOA JAAGO`, images: event.image ? [{ url: event.image }] : undefined },
  };
}

export default function Page() {
  return <EventDetailPage />;
}
