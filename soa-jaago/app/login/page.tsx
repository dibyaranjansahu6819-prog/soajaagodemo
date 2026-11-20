// /login — static shell + client-only page (member data lives in the browser). Not indexed.
import type { Metadata } from 'next';
import { LoginClient } from '../client-only';

export const metadata: Metadata = { title: 'Member login', robots: { index: false, follow: false } };

export default function Page() {
  return <LoginClient />;
}
