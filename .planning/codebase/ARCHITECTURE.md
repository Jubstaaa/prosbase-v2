# Architecture

**Analysis Date:** 2026-03-29

## Pattern Overview

**Overall:** Turborepo monorepo with a three-tier architecture: React SPA frontend, Hono REST API backend, and BullMQ background worker process. All services share code through internal packages.

**Key Characteristics:**
- Monorepo with workspaces under `apps/` and `packages/`
- Polyglot persistence: PostgreSQL (relational data via Drizzle ORM), MongoDB (match timeline events), Redis (caching + job queues)
- Background job processing via BullMQ workers on scheduled cron intervals
- Esports data ingested from Riot API and LoL Fandom wiki (Cargo API)
- Docker Compose orchestration for all services in production
- Caddy reverse proxy in front of nginx-served SPA

## Layers

**Web Frontend (SPA):**
- Purpose: User-facing React application for browsing pro player data, leaderboards, probuilds, live games, and streams
- Location: `apps/web/`
- Contains: React components, pages, hooks, API client, styles
- Depends on: `@prosbase/types`, `@prosbase/ui`
- Used by: End users via browser
- State management: TanStack React Query for server state; no global client state library

**API Server:**
- Purpose: REST API serving all data to the web frontend and admin dashboard
- Location: `apps/api/`
- Contains: Hono route handlers, service layer, middleware (auth, cache, error)
- Depends on: `@prosbase/db`, `@prosbase/match-db`, `@prosbase/riot-api`, `@prosbase/types`
- Used by: Web frontend via HTTP

**Background Worker:**
- Purpose: Scheduled data collection, processing, and synchronization tasks
- Location: `apps/worker/`
- Contains: BullMQ workers, queue definitions, seed/migration scripts
- Depends on: `@prosbase/db`, `@prosbase/match-db`, `@prosbase/riot-api`, `@prosbase/types`
- Used by: Runs autonomously on cron schedules

**Database Package (PostgreSQL):**
- Purpose: Drizzle ORM schema definitions, connection management, and migrations
- Location: `packages/db/`
- Contains: Schema files, connection proxy, drizzle config
- Depends on: `drizzle-orm`, `postgres`
- Used by: `@prosbase/api`, `@prosbase/worker`

**Match Database Package (MongoDB):**
- Purpose: MongoDB client for storing match timeline event data (item purchases, skill level-ups)
- Location: `packages/match-db/`
- Contains: MongoDB client, collection helpers, timeline document types
- Depends on: `mongodb`
- Used by: `@prosbase/api`, `@prosbase/worker`

**Riot API Package:**
- Purpose: Wrapper around the Riot Games API using the `twisted` SDK
- Location: `packages/riot-api/`
- Contains: API client functions for accounts, summoners, matches, spectator, leagues
- Depends on: `twisted`, `@prosbase/types`
- Used by: `@prosbase/api`, `@prosbase/worker`

**Types Package:**
- Purpose: Shared TypeScript interfaces and constants used across all apps
- Location: `packages/types/`
- Contains: Riot API response types, domain types (Player, Summoner, Match), constants (regions, ranks, roles)
- Used by: All apps and packages

**UI Package:**
- Purpose: Shared UI components (currently a placeholder)
- Location: `packages/ui/`
- Contains: Empty `index.ts` - stub for future shared components
- Used by: `@prosbase/web`

## Data Flow

**Leaderboard/Player Data Request:**

1. User visits page in React SPA (`apps/web/`)
2. TanStack React Query triggers `api.leaderboard()` or `api.player()` call via `apps/web/src/lib/api.ts`
3. Request hits nginx which proxies `/api/` to Hono API server at port 3001
4. Cache middleware (`apps/api/src/middleware/cache.ts`) checks Redis for cached response; returns immediately if cached
5. Service layer (e.g., `apps/api/src/services/player.service.ts`) queries PostgreSQL via Drizzle ORM
6. Response is cached in Redis with TTL (30s-3600s depending on endpoint) and returned as JSON

**Match Collection Pipeline:**

1. `matchCollectionWorker` runs every 10 minutes (`apps/worker/src/workers/match-collection.ts`)
2. Fetches all summoners with assigned players from PostgreSQL
3. For each summoner, calls Riot API `getMatchIdsByPuuid()` for recent ranked solo queue matches
4. Inserts new match IDs into `summoners_match_list` table
5. Queues `match-process` jobs via BullMQ for each new match
6. `matchProcessWorker` (`apps/worker/src/workers/match-process.ts`) fetches full match data + timeline from Riot API
7. Match info stored in PostgreSQL (`summoners_match_info`, `teams_match_info`); timeline events stored in MongoDB (`match_timeline_events`)

**Probuild Detail Request:**

1. API receives request for `/api/probuilds/:matchId`
2. Service (`apps/api/src/services/probuilds.service.ts`) queries PostgreSQL for match + player data
3. Timeline data (item purchases, skill level-ups) fetched from MongoDB `match_timeline_events` collection
4. Combined response returned with full scoreboard and timeline

**Esports Data Sync:**

1. `startEsportsSyncLoop()` runs as a long-running loop (not BullMQ) in the worker process
2. Scrapes LoL Fandom wiki Cargo API for teams, players, leagues, nationalities, social links
3. Upserts data into PostgreSQL tables: `players`, `teams`, `leagues`, `team_leagues`, `player_nationalities`, `player_social_links`

**State Management:**
- Server state: TanStack React Query with 30s stale time and 1 retry (`apps/web/src/main.tsx`)
- No client-side global state store (no Redux, Zustand, etc.)
- Dark mode is hard-coded on via `document.documentElement.classList.add('dark')` in `apps/web/src/main.tsx`

## Key Abstractions

**Route + Service Pattern (API):**
- Purpose: Separation of HTTP handling from business logic
- Route files: `apps/api/src/routes/*.ts` - Parse params, call service, return JSON
- Service files: `apps/api/src/services/*.ts` - Database queries and business logic
- Pattern: Each route file creates a `new Hono()` sub-app, mounted in `apps/api/src/index.ts`

**BullMQ Worker Pattern:**
- Purpose: Scheduled background processing with retry and concurrency control
- Queue definitions: `apps/worker/src/queues/index.ts`
- Worker implementations: `apps/worker/src/workers/*.ts`
- Pattern: Each worker is a `new Worker(queueName, handler, { connection })` export; schedulers set cron intervals

**Database Schema as Single Source of Truth:**
- Purpose: Drizzle ORM schema defines both TypeScript types and database structure
- Schema files: `packages/db/src/schema/*.ts`
- Pattern: Tables defined with `pgTable()`, relations defined separately with `relations()`, all re-exported from `packages/db/src/schema/index.ts`

**API Client Object (Frontend):**
- Purpose: Centralized API access from the frontend
- Location: `apps/web/src/lib/api.ts`
- Pattern: Two exported objects - `api` (public endpoints) and `adminApi` (admin dashboard endpoints). Each method is a simple `fetch()` wrapper returning parsed JSON.

## Entry Points

**API Server:**
- Location: `apps/api/src/index.ts`
- Triggers: Bun runtime starts HTTP server via `export default { port, fetch }`
- Responsibilities: Mount all route sub-apps, apply global middleware (logger, CORS, error handler)

**Web Frontend:**
- Location: `apps/web/src/main.tsx`
- Triggers: Browser loads `apps/web/index.html` which loads the entry script
- Responsibilities: Initialize React, QueryClient, Google Analytics, render App with RouterProvider

**Worker Process:**
- Location: `apps/worker/src/index.ts`
- Triggers: Bun runtime executes `main()` function
- Responsibilities: Ensure MongoDB indexes, run seed check, setup BullMQ schedulers, start all workers, start esports sync loop

**Database Migrations:**
- Location: `packages/db/drizzle.config.ts` + `packages/db/Dockerfile`
- Triggers: `docker compose run --rm migrate` or `bun run db:migrate`
- Responsibilities: Run Drizzle Kit migrations against PostgreSQL

## Error Handling

**Strategy:** Catch-all middleware at the API layer with console.error logging; no external error tracking service.

**Patterns:**
- Global error handler middleware in `apps/api/src/middleware/error.ts`: wraps all route handlers in try/catch, logs to console, returns `{ error: message }` with 500 status
- Service-level try/catch in specific routes (e.g., admin summoner fetch, live game check) returning appropriate 404/500 codes
- Worker jobs log errors via `worker.on('failed', ...)` in `apps/worker/src/index.ts`; BullMQ provides automatic retry with exponential backoff (e.g., match-process jobs: 3 attempts, 30s backoff)
- Frontend: Error boundary component at `apps/web/src/components/error-boundary.tsx`; React Router `errorElement` for route-level errors

## Cross-Cutting Concerns

**Logging:** Console-based only. Hono's built-in `logger()` middleware for HTTP request logging. `console.log` / `console.error` throughout worker processes with `[WorkerName]` prefixes.

**Validation:** Minimal. Route handlers do basic null/empty checks on query params. No schema validation library (no Zod, no Yup). Admin routes check for required fields manually.

**Authentication:** Admin-only. Custom token-based auth in `apps/api/src/middleware/auth.ts`. SHA-256 signed payload stored in `admin_token` httpOnly cookie. 7-day expiry. Single shared password (no user accounts). `adminAuth` middleware guards all `/api/admin/*` routes.

**Caching:** Redis-based response caching via `apps/api/src/middleware/cache.ts`. Cache keys derived from URL or custom key functions. TTLs vary: 30s (streams), 60s (probuilds), 120s (players, leaderboard), 300s (ghosts, teams), 3600s (ranks, regions, leagues, match details).

**Pagination:** Standardized via `getPagination()` and `paginatedResponse()` helpers in `apps/api/src/lib/utils.ts`. Returns `{ data, meta: { page, limit, total, totalPages, hasNextPage, hasPrevPage } }`.

## Worker Schedule Summary

| Worker | Queue | Interval | Purpose |
|--------|-------|----------|---------|
| `leaderboardUpdateWorker` | `leaderboard-update` | 5 min | Refresh summoner ranks from Riot API |
| `matchCollectionWorker` | `match-collection` | 10 min | Collect new match IDs for tracked summoners |
| `matchProcessWorker` | `match-process` | On-demand (queued) | Fetch and store full match data + timelines |
| `ghostDiscoveryWorker` | `ghost-discovery` | 10 min | Discover unassigned high-elo accounts |
| `nameChangeWorker` | `name-change` | 30 min | Detect summoner name changes |
| `summonerRefreshWorker` | `summoner-refresh` | 10 sec | Refresh individual summoner data |
| `seasonArchiveWorker` | `season-archive` | 6 hours | Archive summoner ranks at split boundaries |
| `streamStatusWorker` | `stream-status` | 2 min | Check Twitch stream status |
| `esportsSyncLoop` | N/A (loop) | Continuous | Sync teams/players/leagues from LoL Fandom wiki |

## Deployment Architecture

**Production:**
- Single Digital Ocean droplet
- Docker Compose orchestration with 6 services: `postgres`, `mongo`, `redis`, `api`, `worker`, `web`
- `migrate` service runs as a one-shot container before `api` and `worker` start
- `web` container serves built SPA via nginx; nginx proxies `/api/` to the `api` container
- Caddy sits in front as a TLS-terminating reverse proxy for `beta.prosbase.com`
- GitHub Actions deploys on push to `main` via SSH: `git pull` + `docker compose build` + `docker compose up -d`

---

*Architecture analysis: 2026-03-29*
