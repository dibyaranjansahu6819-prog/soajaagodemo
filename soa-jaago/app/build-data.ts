// Build-time reads of the public API, used only to pre-render one page per event and to fill the sitemap.
// Best effort: when the API cannot be reached while building, the build still succeeds (it just generates no
// per-event pages) and every event page is served from the shared client page instead.
import type { EventItem } from '../src/data/mockData';

const API = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000/api/v1').replace(/\/+$/, '');

export async function buildEvents(): Promise<EventItem[]> {
  try {
    const res = await fetch(`${API}/public/events/?pageSize=100`, { cache: 'no-store' });
    if (!res.ok) return [];
    const body = (await res.json()) as { results?: EventItem[] } | EventItem[];
    return Array.isArray(body) ? body : body.results ?? [];
  } catch {
    return [];
  }
}
