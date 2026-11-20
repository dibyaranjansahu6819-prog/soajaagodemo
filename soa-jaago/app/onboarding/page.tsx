// /onboarding — static shell + client-only page (member data lives in the browser). Not indexed.
import type { Metadata } from 'next';
import { OnboardingClient } from '../client-only';

export const metadata: Metadata = { title: 'Join SOA JAAGO', robots: { index: false, follow: false } };

export default function Page() {
  return <OnboardingClient />;
}
