# @prosbase/api

The Hono API behind prosbase.com, the OBS overlay and the desktop app. Every route is under `/api`; `GET /api/health` is the health check.

## Layout

| Path                | What                                                                                                   |
| ------------------- | ------------------------------------------------------------------------------------------------------ |
| `src/index.ts`      | Entry point: middleware order, CORS, body limit, error handler, route mounting, the exported `AppType` |
| `src/env.ts`        | zod schema of the environment; the process exits on startup if it does not parse                       |
| `src/routes/`       | One Hono router per resource (`players`, `leaderboard`, `esports`, `live`, `admin`, `overlay`, ...)    |
| `src/services/`     | Queries and business logic the routes call                                                             |
| `src/middleware/`   | Admin auth, response cache, rate limits, request log, validation, error handler                        |
| `src/lib/`          | Helpers shared by several routes or services                                                           |
| `src/test/setup.ts` | Test preload: replaces every service URL with a closed port and stubs Postgres and Redis               |

The web app's typed client (`hono/client`) is built from `AppType`, so routes are registered in one chain in `src/index.ts`. Keep it that way, or the new route is invisible to the client.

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

Optional: `REDIS_URL` (default `redis://localhost:6379`), `CACHE_REDIS_URL` (response cache; falls back to `REDIS_URL`), `PORT` (default 3001), `CORS_ORIGIN` (comma-separated, default `http://localhost:3000`), `SITE_URL`, `LOG_LEVEL`, `NODE_ENV`, `OVERLAY_KEY` (overlay endpoints), `PROFILE_DISCORD_WEBHOOK_URL` (profile request notifications), `DO_SPACES_*` (player image uploads), `ADMIN_TOTP_SECRET` (second factor for admin login), `RIOT_API_KEY` (live-game and admin account lookups, read by `@prosbase/riot-api`), `LOLESPORTS_API_KEY` (read by `@prosbase/lolesports`). An empty value counts as unset, and each optional feature switches itself off without its keys.

## Things to know

- **Admin auth.** `POST /api/admin/login` checks `ADMIN_PASSWORD` (and the TOTP code when `ADMIN_TOTP_SECRET` is set) and sets a JWT signed with `JWT_SECRET` (`hono/jwt`), valid for 7 days, as the `admin_token` cookie. `adminAuth` accepts the cookie or an `Authorization: Bearer` header. Logout puts the token on a revocation list in Redis.
- **Rate limits** key on `CF-Connecting-IP` only and keep their counters in Redis; see [docs/architecture.md](../../docs/architecture.md#rate-limiting).
- **Response cache.** `cache(ttl, key)` from `src/middleware/cache.ts` stores 200 responses in cache-redis and sets the `Cache-Control` header Cloudflare caches on. Admin writes call `invalidatePlayerCaches()`.
- **Errors.** Throw `HTTPException` for an expected failure; anything else is logged and answered with `500 { "error": "Internal server error" }`.
