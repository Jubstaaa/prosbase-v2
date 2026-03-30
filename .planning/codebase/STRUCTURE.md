# Codebase Structure

**Analysis Date:** 2026-03-29

## Directory Layout

```
prosbase-v2/
├── apps/
│   ├── api/                    # Hono REST API server (Bun)
│   ├── web/                    # React SPA frontend (Vite)
│   ├── worker/                 # BullMQ background worker (Bun)
│   ├── desktop/                # Tauri desktop app (stub)
│   └── overlay/                # Stream overlay app (stub)
├── packages/
│   ├── db/                     # PostgreSQL schema + Drizzle ORM
│   ├── match-db/               # MongoDB client for match timelines
│   ├── riot-api/               # Riot Games API wrapper
│   ├── types/                  # Shared TypeScript types + constants
│   └── ui/                     # Shared UI components (placeholder)
├── .github/workflows/          # CI/CD (deploy.yml)
├── .planning/codebase/         # Architecture docs (this file)
├── Caddyfile                   # Caddy reverse proxy config
├── docker-compose.yml          # Production Docker services
├── docker-compose.dev.yml      # Dev-only Docker services (PG, Mongo, Redis)
├── package.json                # Root workspace manifest
├── turbo.json                  # Turborepo task config
├── tsconfig.json               # Root TypeScript config
└── bun.lock                    # Bun lockfile
```

## Directory Purposes

**`apps/api/`:**
- Purpose: REST API serving all data to the frontend
- Contains: Route handlers, service layer, middleware, Redis client
- Key files:
  - `src/index.ts`: Hono app setup, route mounting, server export
  - `src/routes/*.ts`: HTTP route definitions (one file per domain)
  - `src/services/*.ts`: Business logic and database queries (one file per domain)
  - `src/middleware/auth.ts`: Admin authentication (cookie-based token)
  - `src/middleware/cache.ts`: Redis response caching middleware
  - `src/middleware/error.ts`: Global error handler
  - `src/redis.ts`: Redis connection singleton
  - `src/lib/utils.ts`: Pagination helpers, param parsers
  - `Dockerfile`: Multi-stage build (Bun)

**`apps/web/`:**
- Purpose: React SPA for end users and admin dashboard
- Contains: Pages, components, hooks, API client, styles, build scripts
- Key files:
  - `src/main.tsx`: App entry point (React root, QueryClient, GA setup)
  - `src/app.tsx`: React Router configuration with all routes
  - `src/lib/api.ts`: API client (`api` and `adminApi` objects)
  - `src/lib/ddragon.ts`: League of Legends Data Dragon asset helpers
  - `src/lib/utils.ts`: General utility functions
  - `src/components/layout.tsx`: Root layout with sidebar + navbar + footer
  - `src/pages/*/`: Page components organized by feature
  - `scripts/generate-seo.ts`: Build-time sitemap generator (queries DB directly)
  - `index.html`: HTML entry point
  - `nginx.conf`: Production nginx config with API proxy
  - `Dockerfile`: Multi-stage build (Bun + nginx)

**`apps/worker/`:**
- Purpose: Background data collection, processing, and sync
- Contains: BullMQ workers, queue definitions, seed scripts
- Key files:
  - `src/index.ts`: Worker bootstrap (starts all workers + schedulers)
  - `src/queues/index.ts`: BullMQ queue definitions + cron schedules
  - `src/workers/*.ts`: Individual worker implementations (8 workers)
  - `src/scripts/seed.ts`: Initial data seeding script
  - `src/scripts/seed-check.ts`: Checks if seeding is needed
  - `src/scripts/esports-sync.ts` / `src/workers/esports-sync.ts`: LoL Fandom wiki data scraper
  - `src/redis.ts`: Redis connection for BullMQ
  - `src/data-redis.ts`: Redis for data caching within worker

**`apps/desktop/`:**
- Purpose: Tauri desktop app (stub, not yet developed)
- Contains: Only `package.json` with Tauri and Vite scripts
- Depends on: `@prosbase/types`

**`apps/overlay/`:**
- Purpose: Stream overlay app (stub, not yet developed)
- Contains: Only `package.json` with Vite scripts
- Depends on: `@prosbase/types`

**`packages/db/`:**
- Purpose: PostgreSQL database layer - schema, connection, migrations
- Contains: Drizzle ORM table definitions, relation definitions, connection proxy
- Key files:
  - `src/index.ts`: Re-exports `db` connection and all schema
  - `src/connection.ts`: Lazy PostgreSQL connection via Proxy pattern
  - `src/schema/index.ts`: Barrel export for all schema files
  - `src/schema/players.ts`: `players`, `player_nationalities`, `player_social_links`, `player_pentakill_videos` tables + relations
  - `src/schema/summoners.ts`: `summoners`, `summoner_name_change_logs` tables + relations
  - `src/schema/matches.ts`: `summoners_match_list`, `summoners_match_info`, `teams_match_info`, `summoners_match_list_summoner` tables + relations
  - `src/schema/teams.ts`: `teams`, `team_social_links` tables + relations
  - `src/schema/leagues.ts`: `leagues`, `team_leagues` tables
  - `src/schema/streams.ts`: `streams` table + relations
  - `src/schema/archives.ts`: `seasons`, `splits`, `split_region_windows`, `summoner_archives` tables + relations
  - `drizzle.config.ts`: Drizzle Kit migration config
  - `drizzle/`: Migration SQL files
  - `Dockerfile`: Migration runner container

**`packages/match-db/`:**
- Purpose: MongoDB client for match timeline event storage
- Contains: MongoDB connection, collection helpers, document type definitions
- Key files:
  - `src/index.ts`: Re-exports client functions and types
  - `src/client.ts`: Lazy MongoDB client, `getTimelineCollection()`, `ensureIndexes()`
  - `src/models/match-timeline.ts`: `MatchTimelineDocument` interface

**`packages/riot-api/`:**
- Purpose: Typed wrapper around Riot Games API endpoints
- Contains: API client factory, region mapping, API call functions
- Key files:
  - `src/index.ts`: All exported API functions (getAccountByRiotId, getMatchById, getActiveGame, etc.)
  - `src/client.ts`: `LolApi` and `RiotApi` singletons from `twisted` library, region/regionGroup converters

**`packages/types/`:**
- Purpose: Shared TypeScript interfaces and constants
- Contains: Domain types, Riot API response types, constant definitions
- Key files:
  - `src/index.ts`: Barrel export
  - `src/api.ts`: Riot API response interfaces (RiotMatchResponse, RiotActiveGame, etc.)
  - `src/constants.ts`: Region list, rank tiers, social platforms, queue IDs, role types
  - `src/player.ts`: Player, Ghost, Stream, NameChangeLog interfaces
  - `src/summoner.ts`: Summoner-related types
  - `src/team.ts`: Team-related types
  - `src/match.ts`: Match-related types
  - `src/game-data.ts`: Game data types

**`packages/ui/`:**
- Purpose: Shared UI component library (currently empty placeholder)
- Contains: Only `src/index.ts` with a comment

## Key File Locations

**Entry Points:**
- `apps/api/src/index.ts`: API server entry
- `apps/web/src/main.tsx`: Web app entry
- `apps/worker/src/index.ts`: Worker process entry

**Configuration:**
- `package.json`: Root workspace config
- `turbo.json`: Turborepo task definitions
- `tsconfig.json`: Root TypeScript config
- `docker-compose.yml`: Production services
- `docker-compose.dev.yml`: Dev database services
- `Caddyfile`: Reverse proxy config
- `apps/web/nginx.conf`: SPA serving + API proxy
- `.github/workflows/deploy.yml`: CI/CD pipeline

**API Routes (all in `apps/api/src/routes/`):**
- `admin.ts`: Admin CRUD operations (summoners, players, pentakills, seasons, splits)
- `game-data.ts`: Static data (ranks, regions, countries, leagues, teams, seasons, patches)
- `ghosts.ts`: Ghost/unidentified player accounts
- `leaderboard.ts`: Pro player leaderboard
- `live-game.ts`: Live game spectator lookup
- `pentakills.ts`: Pentakill highlights
- `players.ts`: Player profiles, overviews, records
- `probuilds.ts`: Pro build browsing and match details
- `search.ts`: Global search
- `streams.ts`: Twitch stream listings

**API Services (all in `apps/api/src/services/`):**
- `game-data.service.ts`: Leagues, teams, regions, countries, seasons, patches
- `ghost.service.ts`: Ghost player queries
- `leaderboard.service.ts`: Leaderboard ranking logic
- `live-game.service.ts`: Riot spectator API integration
- `pentakill.service.ts`: Pentakill queries
- `player.service.ts`: Player profiles, overview stats, peak rank calculations, records
- `probuilds.service.ts`: Pro build queries + MongoDB timeline integration
- `search.service.ts`: Multi-entity search
- `stream.service.ts`: Stream status queries

**Database Schema (all in `packages/db/src/schema/`):**
- `players.ts`: Players, nationalities, social links, pentakill videos
- `summoners.ts`: Summoner accounts, name change logs
- `matches.ts`: Match list, match info, team match info, match-summoner junction
- `teams.ts`: Teams, team social links
- `leagues.ts`: Leagues, team-league junction
- `streams.ts`: Twitch streams
- `archives.ts`: Seasons, splits, split region windows, summoner archives

**Web Pages (all in `apps/web/src/pages/`):**
- `leaderboard/leaderboard.tsx`: Homepage - pro player leaderboard
- `player/player.tsx`: Player profile page
- `probuilds/probuilds.tsx`: Pro builds browser
- `champions/champions.tsx` + `champion-detail.tsx`: Champion listing and detail
- `teams/teams.tsx` + `team-detail.tsx`: Team listing and detail
- `leagues/leagues.tsx` + `league-detail.tsx`: League listing and detail
- `streams/streams.tsx`: Live stream listings
- `live-game/live-game.tsx`: Live game lookup
- `ghosts/ghosts.tsx`: Unidentified accounts
- `pros/pros.tsx`: Pro players listing
- `search/search.tsx`: Search results
- `create-profile/create-profile.tsx`: Profile creation
- `dashboard/login.tsx` + `guard.tsx` + `layout.tsx`: Admin dashboard shell
- `dashboard/overview.tsx`: Admin overview
- `dashboard/assign.tsx`: Summoner-to-player assignment
- `dashboard/summoners.tsx`: Summoner management
- `dashboard/pentakills.tsx` + `pentakill-videos.tsx`: Pentakill management
- `dashboard/seasons.tsx`: Season/split management

**Workers (all in `apps/worker/src/workers/`):**
- `leaderboard-update.ts`: Refreshes summoner ranks
- `match-collection.ts`: Collects new match IDs
- `match-process.ts`: Processes full match data
- `ghost-discovery.ts`: Discovers unassigned high-elo accounts
- `name-change.ts`: Detects summoner name changes
- `summoner-refresh.ts`: Refreshes summoner data
- `season-archive.ts`: Archives rank data at split boundaries
- `stream-status.ts`: Updates Twitch stream statuses
- `esports-sync.ts`: Syncs from LoL Fandom wiki (runs as loop, not BullMQ)

## Naming Conventions

**Files:**
- `kebab-case.ts` / `kebab-case.tsx`: All source files use kebab-case
- `*.service.ts`: Service layer files in the API
- `*.ts` routes named after their domain (e.g., `players.ts`, `probuilds.ts`)

**Directories:**
- `kebab-case/`: All directories use kebab-case
- Page directories match URL segments (e.g., `live-game/`, `create-profile/`)
- Schema files match domain names (e.g., `players.ts`, `matches.ts`, `archives.ts`)

**Packages:**
- `@prosbase/<name>`: All workspace packages use the `@prosbase` scope
- Package names match directory names under `packages/` or `apps/`

**Database:**
- Table names: `snake_case` plural (e.g., `players`, `summoners_match_list`)
- Column names: `snake_case` (e.g., `game_name`, `league_points`)
- Index names: `table_column_idx` pattern (e.g., `players_slug_idx`, `match_info_champion_idx`)

## Where to Add New Code

**New API Endpoint:**
- Create route handler: `apps/api/src/routes/<domain>.ts`
- Create service with business logic: `apps/api/src/services/<domain>.service.ts`
- Mount route in `apps/api/src/index.ts` via `app.route('/api/<path>', routeExport)`
- Apply cache middleware if needed: `cache(ttlSeconds)`
- Use `getPagination()` + `paginatedResponse()` for list endpoints

**New Database Table:**
- Add table + relations to appropriate file in `packages/db/src/schema/` (or create new file)
- Export from `packages/db/src/schema/index.ts`
- Run `bun run db:generate` in `packages/db/` to generate migration
- Run `bun run db:migrate` or `db:push` to apply

**New Web Page:**
- Create directory: `apps/web/src/pages/<page-name>/`
- Create component: `apps/web/src/pages/<page-name>/<page-name>.tsx`
- Add route in `apps/web/src/app.tsx` inside the `children` array of the Layout route
- Use `api.<method>()` from `apps/web/src/lib/api.ts` for data fetching
- Wrap in TanStack Query `useQuery()` hook

**New Shared Component:**
- Add to `apps/web/src/components/<component-name>.tsx` (app-specific)
- Or add to `packages/ui/src/` if truly shared across apps

**New Background Worker:**
- Create worker: `apps/worker/src/workers/<name>.ts`
- Create queue in `apps/worker/src/queues/index.ts`
- Add scheduler in `setupSchedulers()` function
- Import and register in `apps/worker/src/index.ts` workers array

**New Riot API Function:**
- Add function to `packages/riot-api/src/index.ts`
- Add response type to `packages/types/src/api.ts`

**New Shared Type:**
- Add to appropriate file in `packages/types/src/`
- Export from `packages/types/src/index.ts`

## Special Directories

**`packages/db/drizzle/`:**
- Purpose: SQL migration files generated by Drizzle Kit
- Generated: Yes (via `bun run db:generate`)
- Committed: Yes

**`apps/web/public/`:**
- Purpose: Static assets served by nginx/Vite
- Contains: `robots.txt`, generated sitemaps
- Generated: Partially (sitemaps generated at build time by `scripts/generate-seo.ts`)
- Committed: Yes

**`.github/workflows/`:**
- Purpose: GitHub Actions CI/CD pipeline
- Contains: `deploy.yml` - SSH-based deploy to Digital Ocean on push to main
- Committed: Yes

**`.planning/codebase/`:**
- Purpose: Architecture and analysis documentation
- Generated: By codebase mapping tools
- Committed: Yes

---

*Structure analysis: 2026-03-29*
