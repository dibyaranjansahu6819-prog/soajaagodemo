// Public events list for the local-admin screens (a local admin cannot read admin/events/, which is main-admin only).
import { aGet, rows } from './adminApi';
import { mediaUrl } from '../lib/api';
import type { EventItem } from '../data/mockData';

export async function publicEvents(): Promise<EventItem[]> {
  const page = await aGet('public/events/', { pageSize: 100 });
  return rows<EventItem>(page).map((e) => ({ ...e, image: mediaUrl(e.image) }));
}
