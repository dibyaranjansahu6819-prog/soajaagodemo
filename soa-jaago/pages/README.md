# Intentionally empty

Next.js looks for a `pages/` folder at the project root before `src/pages/`. This empty folder
stops it from treating `src/pages/` (the existing page components) as Pages Router routes.
All routes live in `app/` (App Router). Do not add files here: only `.tsx`/`.ts` files would
become routes (`pageExtensions` in next.config.ts), so this README is ignored.
