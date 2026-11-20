// /events/[id] — one static HTML page per event, generated at build time from the event data
// (generateStaticParams). Unknown ids are not generated, so the host serves the 404 page.
import type { Metadata } from 'next';
import EventDetailPage from '../../../src/pages/EventDetailPage';
import { EVENTS, MISSIONS } from '../../../src/data/mockData';

export const dynamicParams = false;

export function generateStaticParams() {
  // landing "Book now" buttons link missions to /events/<mission id>, so those ids get a page too
  const ids = new Set([...EVENTS.map((e) => e.id), ...MISSIONS.map((m) => m.id)]);
  return [...ids].map((id) => ({ id }));
}

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }): Promise<Metadata> {
  const { id } = await params;
  const event = EVENTS.find((e) => e.id === id);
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
