import type { MetadataRoute } from 'next';
import { buildEvents } from './build-data';
import { PUBLIC_ROUTES, SITE_URL } from './site';

export const dynamic = 'force-static';

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const pages = PUBLIC_ROUTES.map((path) => ({ url: `${SITE_URL}${path === '/' ? '' : path}`, changeFrequency: 'weekly' as const, priority: path === '/' ? 1 : 0.7 }));
  const events = (await buildEvents()).map((e) => ({ url: `${SITE_URL}/events/${e.id}`, changeFrequency: 'weekly' as const, priority: 0.5 }));
  return [...pages, ...events];
}
