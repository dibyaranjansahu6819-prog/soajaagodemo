// /dashboard — static shell + client-only page (member data lives in the browser). Not indexed.
import type { Metadata } from 'next';
import { MemberDashboardClient } from '../client-only';

export const metadata: Metadata = { title: 'My dashboard', robots: { index: false, follow: false } };

export default function Page() {
  return <MemberDashboardClient />;
}
