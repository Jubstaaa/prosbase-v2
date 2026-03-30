# Codebase Concerns

**Analysis Date:** 2026-03-29

## Security Considerations

**Hardcoded Default Admin Credentials:**
- Risk: The admin password and JWT secret have hardcoded fallback values that are trivially guessable (`prosbase-admin-2024` and `prosbase-jwt-secret-key`). If `ADMIN_PASSWORD` or `JWT_SECRET` env vars are not set, the admin panel is wide open.
- Files: `apps/api/src/middleware/auth.ts` (lines 4-5)
- Current mitigation: None. The fallback values are used directly.
- Recommendations: Remove default fallback values entirely. Throw an error on startup if these env vars are not set, similar to how `DATABASE_URL` is handled in `packages/db/src/connection.ts`.

**Custom JWT Implementation (Not Standard JWT):**
- Risk: The auth system uses a custom token format (base64-encoded payload + SHA-256 HMAC) rather than standard JWT (RFC 7519). This is a HMAC-based scheme but does not follow the JWT spec (no header, no standard claims). The signature uses simple string concatenation (`JWT_SECRET + JSON.stringify(payload)`) which could be vulnerable to length-extension attacks depending on hash function behavior.
- Files: `apps/api/src/middleware/auth.ts` (lines 15-49)
- Current mitigation: Token is stored in httpOnly cookie with sameSite=Lax.
- Recommendations: Use a proper JWT library (e.g., `hono/jwt` which is available in the Hono framework already being used). This provides standard token handling, algorithm specification, and well-tested signature verification.

**No Rate Limiting on API:**
- Risk: No rate limiting on any public API endpoint. The search endpoint, leaderboard, and probuilds endpoints can be abused with high-frequency requests. The admin login endpoint has no brute-force protection.
- Files: `apps/api/src/index.ts`, `apps/api/src/routes/admin.ts` (line 12)
- Current mitigation: None.
- Recommendations: Add rate limiting middleware (Hono has `hono/rate-limiter` or use a Redis-based rate limiter since Redis is already available). Priority: admin login brute-force protection is critical.

**CORS Origin Accepts Wildcard via Env:**
- Risk: The `CORS_ORIGIN` env var defaults to `http://localhost:3000` but accepts any single origin. If misconfigured (e.g., set to `*`), credentials-based requests could be exploited. The `credentials: true` flag combined with a permissive origin is dangerous.
- Files: `apps/api/src/index.ts` (lines 17-23)
- Current mitigation: Defaults to localhost.
- Recommendations: Validate the CORS_ORIGIN value at startup. Consider using an allowlist of origins.

**No Input Validation Library:**
- Risk: Request body validation is done manually with basic truthy checks. No schema validation (e.g., Zod, Valibot) is used. The admin route at `POST /summoners` (line 82) accepts `await c.req.json()` with no validation at all -- any JSON body is passed directly to the database insert.
- Files: `apps/api/src/routes/admin.ts` (line 82), all route files
- Current mitigation: Some endpoints do basic truthy checks (`if (!body.playerId || !body.championId`).
- Recommendations: Add Zod or Valibot for request body validation on all endpoints. This prevents malformed data from reaching the database layer.

**Redis Has No Authentication:**
- Risk: The Redis instance in docker-compose has no password configured. In production, if the Redis port is accidentally exposed, data can be read/written by anyone.
- Files: `docker-compose.yml` (lines 23-27), `apps/api/src/redis.ts`
- Current mitigation: None visible.
- Recommendations: Add `requirepass` to Redis configuration or use `REDIS_URL` with authentication.

## Performance Bottlenecks

**Leaderboard Loads ALL Rows Then Paginates In-Memory:**
- Problem: `getLeaderboard()` fetches ALL matching summoner rows from the database using `selectDistinctOn`, sorts them in JavaScript, then slices for pagination. With thousands of pro players this means every leaderboard request loads the entire dataset.
- Files: `apps/api/src/services/leaderboard.service.ts` (lines 64-95)
- Cause: The `selectDistinctOn` + JS sort pattern cannot be paginated at the database level because the final ordering differs from the distinctOn ordering.
- Improvement path: Use a materialized view or a dedicated leaderboard table that is pre-computed by the leaderboard-update worker. This would allow proper SQL `LIMIT`/`OFFSET` pagination.

**Player Overview Makes Multiple Sequential DB Queries:**
- Problem: `getPlayerOverviewBySlug()` is a very large function (~200 lines) that makes many sequential database queries: player lookup, summoner list, then for each unique region it calls `getPlacementRows()` which itself does two queries (summoners + nationalities). For a player with accounts in 3 regions, this results in 8+ database round trips.
- Files: `apps/api/src/services/player.service.ts` (lines 206-416)
- Cause: The placement calculation requires fetching all summoners globally, then per-region, which cannot easily be combined.
- Improvement path: Cache placement data in Redis (it only changes every 5 minutes when the leaderboard worker runs). The overview endpoint has a 120s cache but the underlying computation is expensive.

**Redis KEYS Command Used in Production:**
- Problem: `redis.keys(pattern)` is used for cache invalidation. The `KEYS` command blocks Redis and scans all keys, which is O(N) where N is the total number of keys in the database. This becomes a performance problem as the key space grows.
- Files: `apps/api/src/middleware/cache.ts` (line 23), `apps/worker/src/workers/match-process.ts` (line 212), `apps/worker/src/workers/leaderboard-update.ts` (line 83)
- Cause: Pattern-based cache invalidation using `KEYS` instead of `SCAN`.
- Improvement path: Replace `redis.keys()` with `redis.scanStream()` or better yet, use Redis key prefixes with explicit deletion or pub/sub-based invalidation.

**Probuilds Count Query Joins Fewer Tables Than Data Query:**
- Problem: The count query in `getProbuilds()` joins `matchInfo -> summoners -> players` but the data query also joins `matchList` and `teamMatchInfo`. If filters on `matchList` fields are added later, the count will be wrong. More immediately, the count query still performs expensive joins when a simple count on a narrower query would suffice.
- Files: `apps/api/src/services/probuilds.service.ts` (lines 31-98)
- Cause: Count and data queries are not symmetrical.
- Improvement path: Ensure count query matches data query joins, or use a window function to get the count in a single query.

**Match Collection Processes Summoners Sequentially:**
- Problem: The `matchCollectionWorker` iterates all active summoners in a single `for` loop, making Riot API calls one-by-one. With hundreds of summoners, this cycle takes a very long time.
- Files: `apps/worker/src/workers/match-collection.ts` (lines 13-49)
- Cause: Sequential processing with no parallelism.
- Improvement path: Process summoners in parallel batches (similar to how `summonerRefreshWorker` uses `PARALLEL_SUMMONER_REQUESTS = 8`).

**Esports Sync Inserts Players One-by-One:**
- Problem: The esports sync loop processes thousands of players, teams, and leagues with individual `INSERT ... ON CONFLICT UPDATE` statements. This results in thousands of individual database round trips.
- Files: `apps/worker/src/workers/esports-sync.ts` (lines 284-529)
- Cause: Row-by-row processing pattern.
- Improvement path: Batch inserts using `db.insert().values([...arrayOfValues])` with conflict handling. Process social links and nationalities in batches too.

## Tech Debt

**Duplicated `rankToScore` Function:**
- Issue: The `rankToScore` function is duplicated across three files with slight variations. The version in `player.service.ts` handles apex tiers differently from the one in `summoner-refresh.ts`.
- Files: `apps/api/src/services/player.service.ts` (lines 14-41), `apps/worker/src/workers/summoner-refresh.ts` (lines 29-54), `apps/api/src/services/leaderboard.service.ts` (uses SQL CASE instead)
- Impact: Bug fixes or rank tier changes must be applied in multiple places. The inconsistent apex tier handling could cause ranking discrepancies.
- Fix approach: Extract `rankToScore` to `@prosbase/types` or a shared utilities package. Standardize the apex tier handling.

**Duplicated CASE-Based Rank Scoring SQL:**
- Issue: The SQL `CASE WHEN rank LIKE 'CHALLENGER%' THEN 30...` pattern is duplicated in `player.service.ts`, `leaderboard.service.ts`, and `ghost.service.ts`.
- Files: `apps/api/src/services/player.service.ts` (lines 70-83), `apps/api/src/services/leaderboard.service.ts` (lines 49-62), `apps/api/src/services/ghost.service.ts` (lines 39-51)
- Impact: Rank ordering logic must be updated in three places.
- Fix approach: Create a shared SQL fragment or utility function in the db package.

**Ghost Discovery Worker is a Stub:**
- Issue: The `ghostDiscoveryWorker` runs every 10 minutes but only logs region names. No actual ghost discovery logic is implemented.
- Files: `apps/worker/src/workers/ghost-discovery.ts` (lines 7-17)
- Impact: A scheduled job runs every 10 minutes doing nothing, consuming BullMQ resources.
- Fix approach: Either implement the ghost discovery logic or remove the worker and its scheduler from `apps/worker/src/queues/index.ts` (line 18).

**`any` Type Used for Filter Parameters:**
- Issue: Several service functions accept `filters: any` parameters, bypassing TypeScript type safety.
- Files: `apps/api/src/services/player.service.ts` (line 446 - `getPlayers(filters: any)`), `apps/api/src/services/probuilds.service.ts` (line 6 - `getProbuilds(filters: any)`), `apps/api/src/services/leaderboard.service.ts` (line 9 - `getLeaderboard(filters: any)`)
- Impact: No compile-time safety for filter parameters. Typos in filter keys silently fail.
- Fix approach: Define explicit filter interfaces for each service function.

**Silent `catch {}` Blocks:**
- Issue: Multiple empty catch blocks swallow errors silently, making debugging difficult.
- Files: `apps/worker/src/workers/esports-sync.ts` (lines 141, 379, 419), `apps/worker/src/workers/match-process.ts` (line 208), `apps/api/src/services/probuilds.service.ts` (line 192)
- Impact: Failures in timeline fetching, social link insertion, and image URL resolution are silently ignored.
- Fix approach: Add at minimum `console.error` logging in catch blocks, or use a structured error tracking approach.

**Two Separate Redis Connections in Worker:**
- Issue: The worker uses two separate Redis instances: `redis` (for BullMQ queue connections) and `dataRedis` (for data caching). This is intentional but the naming/separation is not documented.
- Files: `apps/worker/src/redis.ts`, `apps/worker/src/data-redis.ts`
- Impact: Confusion about which Redis instance to use for new features.
- Fix approach: Add comments documenting the purpose of each Redis instance, or consolidate if BullMQ allows sharing.

## Error Handling Gaps

**API Client Does Not Check Response Status:**
- Issue: The frontend `api` object (non-admin methods) calls `.then(res => res.json())` without checking `res.ok`. Failed requests (4xx, 5xx) are silently parsed as JSON, potentially returning error objects where data objects are expected. Only `fetchJson()` checks `res.ok`, but it is only used for live game endpoints.
- Files: `apps/web/src/lib/api.ts` (lines 215-270)
- Impact: Frontend components receive error objects instead of expected data shapes, causing runtime errors or displaying wrong information.
- Fix approach: Use `fetchJson()` consistently across all API methods, or create a wrapper that always checks `res.ok`.

**Admin API Client Same Issue:**
- Issue: All `adminApi` methods also use `.then(res => res.json())` without status checks.
- Files: `apps/web/src/lib/api.ts` (lines 47-213)
- Impact: Admin operations that fail server-side appear to succeed on the frontend.
- Fix approach: Same as above -- use a consistent fetch wrapper.

**Error Messages Leak Internal Details:**
- Issue: The global error handler returns `error.message` directly to the client. This can expose internal details like database errors, file paths, or stack traces.
- Files: `apps/api/src/middleware/error.ts` (line 8)
- Impact: Information disclosure to API consumers.
- Fix approach: In production, return generic error messages. Log the full error server-side.

## Test Coverage Gaps

**No Tests Exist:**
- What's not tested: The entire codebase has zero test files. No unit tests, integration tests, or end-to-end tests exist. No test framework is configured.
- Files: No `*.test.*`, `*.spec.*`, `jest.config.*`, or `vitest.config.*` files found anywhere.
- Risk: Any code change can break existing functionality unnoticed. The complex ranking/scoring logic in `player.service.ts`, the custom auth token system, and the worker pipelines are all untested.
- Priority: High. At minimum, the following should have unit tests:
  - `rankToScore()` function (ranking logic)
  - Auth token creation/verification (`apps/api/src/middleware/auth.ts`)
  - Pagination utilities (`apps/api/src/lib/utils.ts`)
  - `fixRole()` mapping function
  - Esports sync data transformations (slugify, country code mapping)

## Scaling Limits

**Leaderboard In-Memory Sort:**
- Current capacity: Works for hundreds to low thousands of summoner-player pairs.
- Limit: As the summoner table grows (currently all Challenger + Grandmaster players across all regions), the in-memory sort becomes the bottleneck. Each request loads the full dataset.
- Scaling path: Pre-compute leaderboard rankings in the leaderboard-update worker and store them in a dedicated table or Redis sorted set.

**Esports Sync Is a Single-Threaded Loop:**
- Current capacity: Processes all leagues, teams, and players from the Leaguepedia wiki every 24 hours.
- Limit: The sync fetches data in batches of 5000 with 3-second delays between requests. With thousands of players and teams, each sync cycle takes a long time. The 5-retry-per-request pattern with exponential backoff can extend this further.
- Scaling path: Implement incremental sync (only fetch changes since last sync) rather than full resync every 24 hours.

**MongoDB TTL Index on Timelines:**
- Current capacity: Match timeline documents auto-expire after 90 days.
- Limit: This is appropriate for the current scale but means historical match data is lost.
- Files: `packages/match-db/src/client.ts` (lines 31-34)
- Scaling path: If historical timelines are needed, implement an archival strategy before TTL expiration.

## Dependencies at Risk

**Twitch OAuth Token is Static:**
- Risk: The `TWITCH_OAUTH_TOKEN` env var appears to be a static token. Twitch OAuth tokens expire (user tokens after ~4 hours, app tokens after ~60 days). If the token expires, stream status checking silently fails.
- Files: `apps/worker/src/workers/stream-status.ts` (line 8)
- Impact: Stream status data goes stale without any alert.
- Migration plan: Implement Twitch OAuth token refresh flow, or use a Twitch app access token with automatic refresh.

**`twisted` Riot API Library:**
- Risk: The `twisted` package (v1.72.2) wraps the Riot Games API. It is a community-maintained library. If the Riot API changes endpoints or authentication, the library may lag behind.
- Files: `packages/riot-api/package.json`, `packages/riot-api/src/client.ts`
- Impact: API calls would fail if Riot makes breaking changes.
- Migration plan: Monitor the `twisted` library for updates. Consider maintaining a thin custom wrapper around the Riot API HTTP endpoints for critical paths.

## Missing Critical Features

**No Logging Infrastructure:**
- Problem: All logging uses `console.log` and `console.error`. No structured logging, no log levels, no log aggregation.
- Files: All worker files, all API route/service files
- Blocks: Production debugging, monitoring, alerting on errors, audit trails for admin actions.

**No Health Check Beyond Basic Ping:**
- Problem: The `/api/health` endpoint returns `{ status: 'ok' }` without checking database, Redis, or MongoDB connectivity.
- Files: `apps/api/src/index.ts` (line 27)
- Blocks: Proper container orchestration health monitoring. Docker/K8s cannot detect if the API is "running but degraded."

**Admin Actions Have No Audit Trail:**
- Problem: Admin operations (assign player, delete summoner, manage seasons) are not logged. There is no record of who did what or when.
- Files: `apps/api/src/routes/admin.ts`
- Blocks: Accountability, rollback capability, debugging data issues.

**No Graceful Shutdown for API:**
- Problem: The API server has no SIGTERM handler. The worker has one (`apps/worker/src/index.ts` line 55), but the API does not. In-flight requests may be dropped during deployment.
- Files: `apps/api/src/index.ts`
- Blocks: Zero-downtime deployments.

---

*Concerns audit: 2026-03-29*
