# @prosbase/api

The Hono API behind prosbase.com, the dashboard and the desktop Stream Manager. `src/index.ts` mounts every feature's router in one chain under `/api`; the web app's typed client (`hono/client`) is built from the exported `AppType`.

## Layout

```
src/
├── features/<name>/   one folder per URL segment (/players, /ghosts, /admin, …)
│   ├── <name>.routes.ts          the router, exported as `<name>Routes`
│   ├── <name>.service.ts         data access and domain rules
│   └── …                         schemas and helpers only this feature uses, with tests
├── lib/               helpers used by two or more features (errors, pagination, query params,
│                      search filters, …); nothing feature-specific
├── middleware/        cross-cutting middleware: auth, cache, error handler, rate limits,
│                      request log, validators
├── test/setup.ts      test preload: stubs Redis and the database (see "Tests")
└── index.ts, env.ts, logger.ts, redis.ts
```

Code lives next to its only user and moves to `lib/` once a second feature needs it. A feature may import another feature's service (meta reads players, game-data, probuilds and esports), but `lib/` never imports from a feature. Folder, file and router names follow the URL segment, in its plural form; `game-data` and `sitemap` (both mounted at `/`) and `live-game` (`/live`) are the exceptions.

## Errors

Services and routes report an expected failure by throwing one of the classes in `src/lib/errors.ts`: `ValidationError` (400), `UnauthorizedError` (401), `NotFoundError` (404), `ConflictError` (409), `TooManyRequestsError` (429), `InternalError` (500 with a message for the client), `UpstreamError` (502) and `UnavailableError` (503). The error handler in `src/middleware/error.ts` maps each to its status and the body `{ "error": message, ...details }`. Anything else is a 500 `{ "error": "Internal server error" }`, which never shows its message. Routes do not build error JSON; only middleware whose options take a response (`bodyLimit`, the rate limiters) does.

- **Naming.** A lookup named `find…` returns `null` when nothing matches; use it where that is a normal answer (page meta, a player's live stream). A lookup named `get…` throws `NotFoundError` instead.
- **Logging.** The handler logs a domain error at its `logLevel`: 4xx not at all, 503 (a known state) at warn, other 5xx at error. A throw can pass `log: false` for an expected state, `context` for fields the log line should carry, and `logMessage` when the line should read differently from the client's message.
- **Naming a 500.** `promise.catch(failsAs('Failed to …'))` gives a failure a message for the client without a try/catch in the route.

## Lists

`src/lib/pagination.ts` builds the two list shapes clients read:

| Shape                        | Used by                                                     | Built with          |
| ---------------------------- | ----------------------------------------------------------- | ------------------- |
| `{ data, meta: PageMeta }`   | numbered pages (`?page=&limit=`), dashboard tables included | `paginatedResponse` |
| `{ data, meta: CursorMeta }` | feeds (`?cursor=&limit=`)                                   | `cursorResponse`    |

`paginatedResponse` takes one options object: `paginatedResponse({ data, freshness?, limit, page, total })`.

## Tests

`bun test` (from this folder, or `bun run test` at the root). `src/test/setup.ts` replaces Redis with an in-memory fake and the database with a recorder: a test decides what each query answers.

- **Service tests** assert what the service asks for (`whereParams`: the values a query filters on; `whereIncludes`: whether it applies a shared condition such as `visiblePlayerCondition()`) and what it makes of the rows it gets back. They never assert SQL text.
- **SQL builders** (`lib/sql/search-filters.ts`, `lib/sql/trigram.ts`, `domain/player-slug.ts`, `features/players/visibility.ts`) are tested on the SQL they produce.
- **Error responses.** `src/error-responses.test.ts` pins the exact error responses clients receive.

## Scripts

| Script               | Does                                    |
| -------------------- | --------------------------------------- |
| `bun run dev`        | `bun --watch src/index.ts` on port 3001 |
| `bun run build`      | Bundle to `dist/` (used by the image)   |
| `bun run test`       | `bun test`, no datastores needed        |
| `bun run type-check` | `tsc --noEmit`                          |
| `bun run lint`       | ESLint                                  |

## Environment

Required: `ADMIN_PASSWORD`, `JWT_SECRET`, `DATABASE_URL`, `MONGODB_URL`.

Optional: `REDIS_URL` (default `redis://redis:6379` (the dev Redis in `docker-compose.dev.yml`)), `CACHE_REDIS_URL` (response cache; falls back to `REDIS_URL`), `PORT` (default 3001), `CORS_ORIGIN` (comma-separated, default `http://localhost:3000`), `SITE_URL`, `LOG_LEVEL`, `NODE_ENV`, `OVERLAY_KEY` (overlay endpoints), `PROFILE_DISCORD_WEBHOOK_URL` (profile request notifications), `DO_SPACES_*` (player image uploads), `ADMIN_TOTP_SECRET` (second factor for admin login), `RIOT_API_KEY` (live-game and admin account lookups, read by `@prosbase/riot-api`), `LOLESPORTS_API_KEY` (read by `@prosbase/lolesports`). An empty value counts as unset, and each optional feature switches itself off without its keys.

## Caching

From the browser inwards:

1. **Cloudflare edge.** The API's cache middleware sets `Cache-Control: public, max-age=N, s-maxage=N, stale-while-revalidate=60` on cacheable responses and reduces `Vary` to `Accept-Encoding` (CORS would otherwise add `Vary: Origin`, which stops Cloudflare from caching). Routes behind auth use an edge TTL of 0, which sends `private, no-store`; every admin response is `no-store`.
2. **cache-redis.** The same middleware stores the response body under a key built from the path and an allow-list of query parameters, sorted, so unknown parameters cannot mint new keys. TTLs are per route, from 30 s (live game, streams) to an hour (static game data). It is a separate Redis with `allkeys-lru`, so a traffic spike evicts cache entries instead of filling the `noeviction` Redis that queues depend on. Without `CACHE_REDIS_URL` it falls back to `REDIS_URL`.
3. **Worker-written Redis data.** The esports worker and the stream-status job write finished JSON to the main Redis with TTLs that outlive several missed runs, so a failed poll keeps serving the last good data instead of overwriting it with nothing.

After admin writes the API deletes the player-related cache patterns; the leaderboard job deletes cached leaderboard responses once fresh ranks are stored. Shared key names that one process writes and another reads live in `packages/shared` (`SHARED_REDIS_KEYS`) and `packages/lolesports` (`ESPORTS_KEYS`); production data sits under those exact strings, so they never change without a migration.

## Rate limiting

`hono-rate-limiter` with its Redis store on the main Redis (`ratelimit:<name>:` keys), so limits hold across restarts and instances. The client key is `CF-Connecting-IP` only: production traffic arrives exclusively through the Cloudflare tunnel, and `X-Forwarded-For` is whatever the client sent.

| Limiter                | Limit                                          | On store outage |
| ---------------------- | ---------------------------------------------- | --------------- |
| `search`               | 60 / min per address                           | open            |
| `leaderboard`          | 60 / min per address                           | open            |
| `live-game`            | 30 / min per address                           | open            |
| `profile-requests`     | 5 / hour per address                           | open            |
| `overlay-verify`       | 10 / min per address                           | closed          |
| `admin-login`          | 5 / 15 min per address                         | closed          |
| `admin-login-failures` | 100 failed logins / 15 min, shared by everyone | closed          |

"Open" means an outage briefly lifts the limit; "closed" means requests are refused until the store is back, for limiters that are the only thing between a secret and unlimited guessing. The admin second factor (`ADMIN_TOTP_SECRET`) adds its own lock after 10 wrong codes in 15 minutes.

## Things to know

Errors and logging are described under [Errors](#errors) above.

- **Sitemaps.** `GET /api/sitemap.xml` (the index) and `GET /api/sitemaps/{static,champions,patches,players-N,teams-N,leagues-N}.xml` are built from the database by `features/sitemap` and kept in process memory, not cache-redis, for an hour. After the hour the old copy is served while one rebuild runs, and a failed rebuild keeps the last good copy and logs `Sitemap rebuild failed`; only the first build after a start makes a request wait. Responses carry `Cache-Control: public, max-age=3600, s-maxage=3600`. URLs use `SITE_URL`, and players whose pages answer 404 are left out. The web server proxies `/sitemap.xml` and `/sitemaps/*.xml` here.
- **Admin auth.** `POST /api/admin/login` checks `ADMIN_PASSWORD` (and the TOTP code when `ADMIN_TOTP_SECRET` is set) and sets a JWT signed with `JWT_SECRET` (`hono/jwt`), valid for 7 days, as the `admin_token` cookie. `adminAuth` accepts the cookie or an `Authorization: Bearer` header. Logout puts the token on a revocation list in Redis.
- **Rate limits** key on `CF-Connecting-IP` only and keep their counters in Redis; see [Rate limiting](#rate-limiting).
- **The manual-player body is strict.** `manualPlayerSchema` (the only strict admin body) answers 400 `Unknown fields: …` to a field it does not know instead of dropping it, so a dashboard tab from an older release fails loudly rather than saving half a player. Other validation failures name the field, e.g. `socialLinks.0.link: Invalid URL`.
    - **Accounts.** In the request body a manual player's accounts are `puuids`; responses list each account's puuid as `summoners[].puuid`. Left out, the player keeps the accounts it has; an empty list releases them all.
    - **Limits.** At most 50 `puuids` of 1 to 100 characters, 10 `nationalities` of up to 10 characters (the service keeps only two-letter codes), and 20 `socialLinks` with a `platform` of up to 50 characters.
    - **Social links** are trimmed, read as `https://` when they have no scheme (the old dashboard stored `twitch.tv/x`), and must then be an `http` or `https` URL with a domain, no user name or password, and at most 512 characters. Anything else, such as `javascript:` or `ftp:`, is a 400.
- **An account's `id` is deprecated in favour of `puuid`.** Admin responses that return accounts (the items of `GET /api/admin/summoners`, each manual player's `summoners[]`, and the account returned by `POST /api/admin/summoners` and `PATCH /api/admin/summoners/:puuid`) carry the account's puuid as both `puuid` and `id`. Read `puuid`; `id` stays for one release so a dashboard tab a deploy behind keeps working ([API contract](../../README.md#contributing)), then it is removed.
- **`uuid` override.** The root `package.json` pins `uuid` to 11.1.1 through `overrides`. exceljs (the xlsx exports) is the only package that depends on uuid, and its latest release, 4.4.0, still asks for uuid 8, which has GHSA-w5hq-g745-h8pq. exceljs only calls `v4()`, through `require`, and 11.1.1 is the fixed release that still ships CommonJS. Remove the override once an exceljs release no longer depends on uuid 8.
- **Response cache.** `cache(ttl, key)` from `src/middleware/cache.ts` stores 200 responses in cache-redis and sets the `Cache-Control` header Cloudflare caches on. Admin writes call `invalidatePlayerCaches()`.
