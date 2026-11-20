// 404 page (static export writes it to out/404.html, which Cloudflare Pages serves for unknown paths).
import type { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = { title: 'Page not found', robots: { index: false } };

export default function NotFound() {
  return (
    <main className="route-404">
      <img src="/images/jaago-logo.png" alt="" width={72} height={72} />
      <h1>Page not found</h1>
      <p>This page doesn’t exist or has moved.</p>
      <div className="route-404__links">
        <Link href="/" className="btn btn-primary">
          Go home
        </Link>
        <Link href="/events" className="btn btn-outline">
          See events
        </Link>
      </div>
    </main>
  );
}
