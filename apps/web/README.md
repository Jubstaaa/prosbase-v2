# @prosbase/web

The prosbase.com front end: a React single-page app built with Vite, Tailwind CSS and HeroUI, plus the small Bun server that serves it in production. The OBS overlay for the desktop app is the `/stream-overlay` route, and the admin panel is `/dashboard`.

## Layout

| Path                          | What                                                                                                                                                                                                                                                                                                                             |
| ----------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/main.tsx`, `src/app.tsx` | Entry and route table (React Router, lazy-loaded pages)                                                                                                                                                                                                                                                                          |
| `src/pages/<route>/`          | Everything only one route uses: the page, its components, hooks and helpers                                                                                                                                                                                                                                                      |
| `src/features/`               | Domain modules used by several routes (esports, probuilds)                                                                                                                                                                                                                                                                       |
| `src/components/`             | Domain-free UI shared across routes, and the layout                                                                                                                                                                                                                                                                              |
| `src/lib/`                    | API client (typed `hono/client` from the API's `AppType`), React Query client, image and Data Dragon helpers                                                                                                                                                                                                                     |
| `server/`                     | Production server (Bun): static files, per-route `<head>` from `/api/meta`, `/api` proxy, `/img` image proxy (`server/image-proxy.ts`), `www.` and `beta.` redirects to `SITE_URL`, and the 301s `/api/meta` asks for (player slugs and champion names in another casing, legacy bare player slugs), which keep the query string |
| `scripts/generate-seo.ts`     | Writes `public/sitemap.xml`, `public/sitemaps/` and `public/robots.txt` from the database                                                                                                                                                                                                                                        |

Player photos and team logos (Leaguepedia uploads on Fandom's CDN) and champion splashes (Data Dragon) are served from the site itself under `/img`, so pages do not open a connection per image host. `src/lib/image-proxy-paths.ts` maps between the two URL spaces and is the allow-list: `/img/fandom/{d1}/{d2}/{file}/w{64|96|256|640}.webp[?cb={14-digit timestamp}]` is Fandom's resized WebP passed through, `/img/splash/{ChampionId}_0.webp` is the Data Dragon base splash resized to at most 1280 px and encoded as WebP (quality 50) with sharp, for champions in `src/lib/champion-icon-ids.json`. Any other path or query is a 404. A wiki upload the codec refuses still gets Fandom's resized URL, straight from Fandom, and a champion newer than the list Data Dragon's own URL. The server bounds misses: an 8 s deadline that includes the wait for a slot, 3 MiB bodies, raster types only, two lanes (hero photos and splashes two at a time, thumbnails six) that each queue at most 50 loads and answer 503 beyond that, and 16 MiB in memory (splashes a day, thumbnails an hour). Cloudflare caches the `.webp` responses at the edge. In `bun run dev`, Vite proxies the same paths straight to the upstream without resizing.

Use HeroUI components before writing your own. New code goes into the route folder that uses it and moves to `features/` or `components/` once a second route needs it.

File names: hooks are `use-*.ts`, helpers `*.utils.ts`, and React Query definitions `*.queries.ts` (`queryOptions` factories with keys of the form `[resource, kind, params]`, so a write can invalidate a resource by prefix). A props type lives in its component; a `*.types.ts` file holds only types several files share.

## Scripts

| Script                   | Does                                                                                                                                           |
| ------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| `bun run dev`            | Vite dev server on http://localhost:3000, talking to the API at `VITE_API_URL`                                                                 |
| `bun run build`          | `generate:seo`, then `vite build` into `dist/`                                                                                                 |
| `bun run generate:seo`   | Sitemaps and robots.txt; without `DATABASE_URL` only static and champion pages                                                                 |
| `bun run generate:icons` | Rank emblems (`public/ranks`) and rune icons (`public/runes`, `src/lib/rune-icon-ids.json`) as small WebP; rerun when Riot adds a tier or rune |
| `bun run preview`        | Vite's preview server for a local build                                                                                                        |
| `bun run test`           | `src/` tests in happy-dom (`src/test/dom.ts`), then the server tests without it                                                                |
| `bun run type-check`     | `tsc --noEmit`                                                                                                                                 |
| `bun run lint`           | ESLint                                                                                                                                         |

## Environment

- Build time (Vite): `VITE_API_URL` (default `http://localhost:3001/api`; the images are built with `/api`), `VITE_GA_MEASUREMENT_ID` (Google Analytics, off when empty).
- `generate:seo`: `DATABASE_URL`, `SITE_URL` (default `https://prosbase.com`).
- `server/index.ts`: `API_ORIGIN` (where `/api` is proxied, an http(s) URL, default `http://api:3001`), `SITE_URL`, `PORT` (default 80), validated in `server/env.ts` at startup.
