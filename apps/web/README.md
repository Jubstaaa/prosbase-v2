# @prosbase/web

The prosbase.com front end: a React single-page app built with Vite, Tailwind CSS and HeroUI, plus the small Bun server that serves it in production. The OBS overlay for the desktop app is the `/stream-overlay` route, and the admin panel is `/dashboard`.

## Layout

| Path                          | What                                                                                                                                                                                                                                                                                                                                                       |
| ----------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/main.tsx`, `src/app.tsx` | Entry and route table (React Router, lazy-loaded pages)                                                                                                                                                                                                                                                                                                    |
| `src/pages/<route>/`          | Everything only one route uses: the page, its components, hooks and helpers                                                                                                                                                                                                                                                                                |
| `src/features/`               | Domain modules used by several routes (esports, probuilds)                                                                                                                                                                                                                                                                                                 |
| `src/components/`             | Domain-free UI shared across routes, and the layout                                                                                                                                                                                                                                                                                                        |
| `src/lib/`                    | API client (typed `hono/client` from the API's `AppType`), React Query client, image and Data Dragon helpers                                                                                                                                                                                                                                               |
| `server/`                     | Production server (Bun): static files, per-route `<head>` from `/api/meta`, `/api` proxy, `/img` image proxy (`server/image-proxy.ts`, `server/image-loader.ts`), `www.` and `beta.` redirects to `SITE_URL`, and the 301s `/api/meta` asks for (player slugs and champion names in another casing, legacy bare player slugs), which keep the query string |
| `scripts/generate-seo.ts`     | Writes `public/sitemap.xml`, `public/sitemaps/` and `public/robots.txt` from the database                                                                                                                                                                                                                                                                  |

Player photos and team logos (Leaguepedia uploads on Fandom's CDN) and champion splashes (Data Dragon) are served from the site itself under `/img`, so pages do not open a connection per image host. `src/lib/image-proxy-paths.ts` builds every such URL (`fandomImageUrl`, `championSplashUrl`) and is the allow-list the server and the Vite dev proxy decode with:

- `/img/fandom/{d1}/{d2}/{file}/w{96|256|640}.webp[?cb={revision}]` is Fandom's resized WebP passed through. Images shown at 40 CSS px or less ask for `SMALL_IMAGE_WIDTH` (96), most others 256, the player page's hero photo 640. `cb` is the wiki's 14-digit upload timestamp (UTC, 2005 to a day ahead); it is sent upstream, and one newer than the copy in memory fetches the image again.
- `/img/splash/{ChampionId}_0.webp` is the Data Dragon base splash resized to at most 1280 px and encoded as WebP (quality 50) with sharp, for champions in `src/lib/champion-icon-ids.json`.
- Any other path or query is a 404. A wiki upload the codec refuses gets Fandom's own resized URL instead, and a champion newer than the list Data Dragon's own URL.

The URLs are a contract with every cache in front of them: widths are add-only (a width dropped from the list turns its edge-cached URLs into 404s), and after a change to the transcode or to what a URL returns, purge the `/img/` prefix in Cloudflare. The `.webp` suffix is a cache hint for Cloudflare, which caches by extension; the real type of the body is in `Content-Type` (a wiki image can be a PNG).

The server (`server/image-proxy.ts` maps outcomes to responses, `server/image-loader.ts` loads) bounds misses with an 8 s deadline that includes the wait for a slot, raster types only, and two lanes chosen by the codec. The hero lane (640 px photos and splashes) runs 2 loads at once, queues 50 and accepts bodies up to 3 MiB; the thumbnail lane runs 16, queues 256 and accepts 512 KiB. Up to 16 MiB of images stay in memory (splashes a day, wiki images an hour). sharp runs without libvips' cache, on one thread, and refuses inputs over 25 MP, so all of it fits the `web` container's 192 MiB (`docker-compose.yml`, no swap: an overrun is an OOM restart).

When Fandom answers that an upload is missing, the proxy drops any copy and answers 404, and logs it (`[web] image proxy upstream has no …`). Data Dragon's 403 for a listed champion's splash keeps the copy like any failure, since it is more likely a refusal than a deletion; with no copy it is the same logged 404. A refetch that fails or finds its lane full serves the copy it had, with `max-age=300`, and logs why (`[web] image proxy failed …, serving the copy it kept`). With no copy, a full lane answers 503 with `Retry-After: 5` and any other failure 502, both `no-store`. In `bun run dev`, Vite proxies the same paths straight to the upstream without resizing.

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
