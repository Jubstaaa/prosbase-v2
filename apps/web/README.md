# @prosbase/web

The prosbase.com front end: a React app in React Router framework mode (server rendering, Vite, Tailwind CSS and HeroUI), served in production by a small Bun server. The OBS overlay for the desktop app is the `/stream-overlay` route, and the admin panel is `/dashboard`.

## Layout

| Path                                           | What                                                                                                                                                                                                                                                                                                                                                                           |
| ---------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `src/root.tsx`, `src/routes.ts`, `src/routes/` | Document, route table and one thin module per route (React Router framework mode). The root loader reads `/api/meta` for the page's status, cache headers, 301s and `<head>`; the dashboard and the overlay render on the client only                                                                                                                                          |
| `src/pages/<route>/`                           | Everything only one route uses: the page, its components, hooks and helpers                                                                                                                                                                                                                                                                                                    |
| `src/features/`                                | Domain modules used by several routes (esports, probuilds, leaderboard, pentakills, social links, dashboard)                                                                                                                                                                                                                                                                   |
| `src/hooks/`                                   | Hooks shared across features (`use-columns`, `use-confirm-dialog`, `use-search`)                                                                                                                                                                                                                                                                                               |
| `src/components/`                              | Shared UI: `ui/` (loading, empty states, virtual lists), `filters/` (toggles and selects), `lol/` (champion and region icons) and the layout                                                                                                                                                                                                                                   |
| `src/lib/`                                     | API client (typed `hono/client` from the API's `AppType`), React Query client, image helpers, `lol/` (Data Dragon, ranks, icon ids) and `links/` (Twitch, YouTube)                                                                                                                                                                                                             |
| `server/`                                      | Production server (Bun, Hono): static files from `build/client`, pages through React Router's request handler, `/api` proxy, `/sitemap.xml` and `/sitemaps/*.xml` proxied to the API, `www.` and `beta.` redirects to `SITE_URL`, and the 301s `/api/meta` asks for (player slugs and champion names in another casing, legacy bare player slugs), which keep the query string |
| `scripts/generate-robots.ts`                   | Writes `public/robots.txt`; the sitemaps are served by the API (`/sitemap.xml` is proxied to it)                                                                                                                                                                                                                                                                               |

Use HeroUI components before writing your own. New code goes into the route folder that uses it and moves to `features/` or `components/` once a second route needs it.

File names: hooks are `use-*.ts`, helpers `*.utils.ts`, and React Query definitions `*.queries.ts` (`queryOptions` factories with keys of the form `[resource, kind, params]`, so a write can invalidate a resource by prefix). A props type lives in its component; a `*.types.ts` file holds only types several files share.

## Scripts

| Script                    | Does                                                                                                                                               |
| ------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| `bun run dev`             | React Router dev server on http://localhost:3000, talking to the API at `VITE_API_URL`                                                             |
| `bun run build`           | `generate:robots`, then `react-router build` into `build/` (`build/client` static files, `build/server/index.js` the server)                       |
| `bun run generate:robots` | robots.txt pointing at `SITE_URL/sitemap.xml`                                                                                                      |
| `bun run generate:icons`  | Rank emblems (`public/ranks`) and rune icons (`public/runes`, `src/lib/lol/rune-icon-ids.json`) as small WebP; rerun when Riot adds a tier or rune |
| `bun run test`            | `src/` tests in happy-dom (`src/test/dom.ts`), then the server tests without it                                                                    |
| `bun run type-check`      | `react-router typegen`, then `tsc --noEmit`                                                                                                        |
| `bun run lint`            | `react-router typegen`, then ESLint                                                                                                                |

## Environment

- Build time (Vite): `VITE_API_URL` (default `http://localhost:3001/api`; the images are built with `/api`), `VITE_GA_MEASUREMENT_ID` (Google Analytics, off when empty). The Google tag (about 200 KB, with a 0.5 s main-thread task) starts on the visitor's first interaction (key, pointer, scroll, touch) or when the page is hidden or left, whichever comes first; route changes before that are queued and sent in order, so a visit with no interaction is still counted when the visitor leaves.
- `generate:robots`: `SITE_URL` (default `https://prosbase.com`).
- `server/index.ts`: `API_ORIGIN` (where `/api` is proxied, an http(s) URL, default `http://api:3001`), `SITE_URL`, `PORT` (default 80), validated in `src/lib/web-env.server.ts` at startup.
