# @prosbase/web

The prosbase.com front end: a React single-page app built with Vite, Tailwind CSS and HeroUI, plus the small Bun server that serves it in production. The OBS overlay for the desktop app is the `/stream-overlay` route, and the admin panel is `/dashboard`.

## Layout

| Path                                         | What                                                                                                                           |
| -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| `src/main.tsx`, `src/app.tsx`                | Entry and route table (React Router, lazy-loaded pages)                                                                        |
| `src/pages/<route>/`                         | Everything only one route uses: the page, its components, hooks and helpers                                                    |
| `src/features/`                              | Domain modules used by several routes (esports, probuilds)                                                                     |
| `src/components/`                            | Domain-free UI shared across routes, and the layout                                                                            |
| `src/lib/`                                   | API client (typed `hono/client` from the API's `AppType`), React Query client, image and Data Dragon helpers                   |
| `serve.ts`, `serve.app.ts`, `serve.utils.ts` | Production server: static files, per-route `<head>` from `/api/meta`, `/api` proxy, `www.` and `beta.` redirects to `SITE_URL` |
| `scripts/generate-seo.ts`                    | Writes `public/sitemap.xml`, `public/sitemaps/` and `public/robots.txt` from the database                                      |

Use HeroUI components before writing your own. New code goes into the route folder that uses it and moves to `features/` or `components/` once a second route needs it.

## Scripts

| Script                 | Does                                                                           |
| ---------------------- | ------------------------------------------------------------------------------ |
| `bun run dev`          | Vite dev server on http://localhost:3000, talking to the API at `VITE_API_URL` |
| `bun run build`        | `generate:seo`, then `vite build` into `dist/`                                 |
| `bun run generate:seo` | Sitemaps and robots.txt; needs `DATABASE_URL`                                  |
| `bun run preview`      | Vite's preview server for a local build                                        |
| `bun run test`         | `bun test` (components, lib and the production server)                         |
| `bun run type-check`   | `tsc --noEmit`                                                                 |
| `bun run lint`         | ESLint                                                                         |

## Environment

- Build time (Vite): `VITE_API_URL` (default `http://localhost:3001/api`; the images are built with `/api`), `VITE_GA_MEASUREMENT_ID` (Google Analytics, off when empty).
- `generate:seo`: `DATABASE_URL`, `SITE_URL` (default `https://prosbase.com`).
- `serve.ts`: `API_ORIGIN` (where `/api` is proxied, default `http://api:3001`), `SITE_URL`, `PORT` (default 80).
