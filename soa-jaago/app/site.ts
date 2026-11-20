// Public site constants shared by metadata, the sitemap and robots.txt.
export const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? 'https://soajaago.com';
export const SITE_NAME = 'SOA JAAGO';

/** Every statically rendered public route (the sitemap lists these). */
export const PUBLIC_ROUTES = ['/', '/events', '/community', '/about', '/why-jaago', '/legends', '/gallery', '/videos'] as const;
