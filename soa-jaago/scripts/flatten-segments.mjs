// Post-build step for `next build` with `output: 'export'` (run by `npm run build`).
//
// Next 16 writes the per-route prefetch data as nested folders, e.g.
//   out/about/__next.about/__PAGE__.txt
//   out/events/e0/__next.events/$d$id/__PAGE__.txt
// but the client router requests flat file names:
//   /about/__next.about.__PAGE__.txt
//   /events/e0/__next.events.$d$id.__PAGE__.txt
// On a static host those requests 404: prefetching fails, in-app navigation falls back to a slower
// full fetch, and the console fills with errors. This copies every nested file to the flat name
// (the nested originals stay). Safe to run more than once.
import { copyFileSync, existsSync, readdirSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

const out = process.argv[2] ?? 'out';
if (!existsSync(out)) {
  console.error(`flatten-segments: ${out}/ not found (run next build first)`);
  process.exit(1);
}

let copied = 0;
function walk(dir) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (name === '_next' && dir === out) continue; // hashed assets, nothing to do
    const st = statSync(p);
    if (st.isDirectory()) {
      if (name.startsWith('__next.')) flatten(dir, p);
      else walk(p);
    }
  }
}

/** routeDir/__next.seg/a/b/__PAGE__.txt → routeDir/__next.seg.a.b.__PAGE__.txt */
function flatten(routeDir, segDir) {
  const stack = [segDir];
  while (stack.length) {
    const d = stack.pop();
    for (const name of readdirSync(d)) {
      const p = join(d, name);
      if (statSync(p).isDirectory()) {
        stack.push(p);
        continue;
      }
      const rel = relative(routeDir, p).split(sep).join('.');
      const target = join(routeDir, rel);
      if (!existsSync(target)) {
        copyFileSync(p, target);
        copied++;
      }
    }
  }
}

walk(out);
console.log(`flatten-segments: ${copied} prefetch file(s) copied to their flat names`);
