// Serves a static build the way Cloudflare Pages does, for local production checks:
//   /events → events.html, /events/e1 → events/e1.html, unknown paths → 404.html,
//   gzip for text files, long cache for hashed /_next/static assets.
// Usage: node scripts/serve-static.mjs [dir=out] [port=4173] [--spa]
//   --spa  serve index.html for unknown paths (how the old Vite build was hosted)
// No dependencies; for local testing only, not a production server.
import { createServer } from 'node:http';
import { createReadStream, existsSync, statSync } from 'node:fs';
import { extname, join, normalize, resolve } from 'node:path';
import { createGzip } from 'node:zlib';

const args = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const spa = process.argv.includes('--spa');
const root = resolve(args[0] ?? 'out');
const port = Number(args[1] ?? 4173);

const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json', '.txt': 'text/plain; charset=utf-8', '.xml': 'application/xml', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.avif': 'image/avif',
  '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.mp4': 'video/mp4', '.glb': 'model/gltf-binary',
};
const COMPRESS = new Set(['.html', '.js', '.css', '.json', '.txt', '.xml', '.svg']);

const isFile = (p) => existsSync(p) && statSync(p).isFile();

function resolveFile(urlPath) {
  const clean = normalize(decodeURIComponent(urlPath)).replace(/^(\.\.[/\\])+/, '');
  const base = join(root, clean);
  if (!base.startsWith(root)) return null;
  for (const c of [base, `${base}.html`, join(base, 'index.html')]) if (isFile(c)) return { file: c, status: 200 };
  if (spa && isFile(join(root, 'index.html'))) return { file: join(root, 'index.html'), status: 200 };
  if (isFile(join(root, '404.html'))) return { file: join(root, '404.html'), status: 404 };
  return null;
}

createServer((req, res) => {
  const path = (req.url ?? '/').split('?')[0];
  const hit = resolveFile(path === '/' ? '/index.html' : path);
  if (!hit) {
    res.writeHead(404, { 'content-type': 'text/plain' }).end('Not found');
    return;
  }
  const ext = extname(hit.file).toLowerCase();
  const headers = {
    'content-type': TYPES[ext] ?? 'application/octet-stream',
    'cache-control': path.startsWith('/_next/static/') || path.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'no-cache',
  };
  const gzip = COMPRESS.has(ext) && /\bgzip\b/.test(req.headers['accept-encoding'] ?? '');
  if (gzip) headers['content-encoding'] = 'gzip';
  res.writeHead(hit.status, headers);
  const stream = createReadStream(hit.file);
  (gzip ? stream.pipe(createGzip()) : stream).pipe(res);
}).listen(port, () => console.log(`Serving ${root} on http://localhost:${port}${spa ? ' (SPA fallback)' : ''}`));
