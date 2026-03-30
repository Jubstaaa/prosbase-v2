# Technology Stack

**Analysis Date:** 2026-03-29

## Languages

**Primary:**
- TypeScript ^5.9.3 - All application and package code (strict mode, ESNext target)

**Secondary:**
- SQL (PostgreSQL) - Database schema via Drizzle ORM migrations
- JSON - Configuration files throughout

## Runtime

**Environment:**
- Bun 1.3.6 - Primary runtime for API, worker, and build tooling
- Node.js (compatible) - Bun provides Node.js API compatibility

**Package Manager:**
- Bun 1.3.6 (declared in root `package.json` via `"packageManager": "bun@1.3.6"`)
- Lockfile: `bun.lock` (present at root)

## Monorepo Structure

**Orchestrator:**
- Turborepo ^2.8.20 - Task orchestration across workspaces
- Config: `turbo.json`
- Workspaces: `apps/*`, `packages/*`

**Apps (5):**
- `@prosbase/api` - REST API server (`apps/api/`)
- `@prosbase/web` - Frontend SPA (`apps/web/`)
- `@prosbase/worker` - Background job processor (`apps/worker/`)
- `@prosbase/desktop` - Desktop app scaffold (`apps/desktop/`) - placeholder only, contains only `package.json`
- `@prosbase/overlay` - Overlay app scaffold (`apps/overlay/`) - placeholder only, contains only `package.json`

**Packages (5):**
- `@prosbase/db` - PostgreSQL database layer (`packages/db/`)
- `@prosbase/match-db` - MongoDB match data layer (`packages/match-db/`)
- `@prosbase/riot-api` - Riot Games API client wrapper (`packages/riot-api/`)
- `@prosbase/types` - Shared TypeScript types (`packages/types/`)
- `@prosbase/ui` - Shared UI components (`packages/ui/`)

## Frameworks

**Core:**
- Hono ^4.12.8 - HTTP framework for the API server (`apps/api/`)
- React ^19.2.4 - Frontend UI framework (`apps/web/`)
- React Router DOM ^7.13.1 - Client-side routing (`apps/web/`)
- BullMQ ^5.71.0 - Job queue framework for background workers (`apps/worker/`)

**UI Component Library:**
- HeroUI ^3.0.1 (`@heroui/react`, `@heroui/snippet`, `@heroui/styles`, `@heroui/theme`) - Component library for web app
- Framer Motion ^12.38.0 - Animation library
- Lucide React ^1.7.0 - Icon library

**Testing:**
- Not detected - No test framework configured

**Build/Dev:**
- Vite ^8.0.1 - Frontend build tool (`apps/web/`)
- @vitejs/plugin-react ^6.0.1 - React plugin for Vite
- Tailwind CSS ^4.2.2 - Utility-first CSS framework (via `@tailwindcss/vite` plugin)
- Drizzle Kit ^0.31.10 - Database migration tool (`packages/db/`)

## Databases

**PostgreSQL 17:**
- Primary relational database
- ORM: Drizzle ORM ^0.45.1
- Driver: `postgres` ^3.4.8 (postgres.js)
- Connection: `DATABASE_URL` env var
- Schema location: `packages/db/src/schema/`
- Schema files: `players.ts`, `teams.ts`, `matches.ts`, `summoners.ts`, `leagues.ts`, `streams.ts`, `archives.ts`
- Migration config: `packages/db/drizzle.config.ts`
- Migration output: `packages/db/drizzle/`

**MongoDB 8:**
- Match timeline event storage (time-series data with 90-day TTL)
- Driver: `mongodb` ^7.1.0 (native driver, no ODM)
- Connection: `MONGODB_URL` env var
- Client: `packages/match-db/src/client.ts`
- Database name: `prosbase`
- Collection: `match_timeline_events`

**Redis 7 (Alpine):**
- Job queue backend for BullMQ
- API response caching (middleware-level)
- Live data caching (stream status, leaderboard)
- Client: `ioredis` ^5.10.1
- Connection: `REDIS_URL` env var
- Two separate Redis client instances in worker: one for BullMQ (`redis.ts`), one for data caching (`data-redis.ts`)

## Key Dependencies

**Critical:**
- `hono` ^4.12.8 - Entire API server built on this; handles routing, CORS, middleware
- `drizzle-orm` ^0.45.1 - All PostgreSQL database access across API, worker, and web (SEO generation)
- `bullmq` ^5.71.0 - All background job scheduling and processing
- `twisted` ^1.72.2 - Riot Games API SDK wrapper with rate limiting
- `ioredis` ^5.10.1 - Redis connectivity for caching and BullMQ
- `mongodb` ^7.1.0 - Match timeline data storage

**Frontend:**
- `@tanstack/react-query` 5.62.0 - Server state management and data fetching
- `@tanstack/react-virtual` ^3.13.23 - Virtualized list rendering
- `react-virtuoso` ^4.18.3 - Additional virtualized list rendering
- `@heroui/react` ^3.0.1 - UI component library
- `react-ga4` ^3.0.1 - Google Analytics 4 integration
- `@lolmath/ddragon` ^2.0.4 - League of Legends Data Dragon asset URLs
- `embla-carousel-react` ^8.6.0 - Carousel component
- `react-country-flag` ^3.1.0 - Country flag display
- `react-intersection-observer` 10.0.3 - Intersection observer hooks

**Utility:**
- `lodash-es` ^4.17.23 - Utility functions (used in API and web)
- `clsx` ^2.1.1 - Conditional className joining
- `tailwind-merge` ^3.5.0 - Tailwind class conflict resolution
- `use-debounce` ^10.1.0 - Debounce hook for search inputs

**Infrastructure:**
- `mysql2` ^3.20.0 - Present in worker dependencies (purpose unclear, possibly for external data import)

## Configuration

**TypeScript:**
- Root config: `tsconfig.json` - ESNext target, strict mode, bundler module resolution, JSX react-jsx
- Key strictness settings: `strict: true`, `noUncheckedIndexedAccess: true`, `noImplicitOverride: true`

**Vite:**
- Config: `apps/web/vite.config.ts`
- Path alias: `@` maps to `apps/web/src/`
- Dev server port: 3000
- Plugins: React, Tailwind CSS

**Environment:**
- `.env.example` at root documents required variables
- Environment variables are read via `process.env` throughout (no dotenv library, Bun handles `.env` natively)

**Build:**
- API: `bun build src/index.ts --outdir dist --target bun` (single-file bundle)
- Worker: Runs source directly via `bun run apps/worker/src/index.ts`
- Web: `vite build` (static SPA output)
- Turbo tasks: `build`, `dev`, `lint`, `type-check`

## Deployment Stack

**Hosting:**
- DigitalOcean (single VPS at `/opt/prosbase`)
- Deployed via GitHub Actions SSH on push to `main`

**Containers (Docker Compose):**
- `postgres` - PostgreSQL 17
- `mongo` - MongoDB 8
- `redis` - Redis 7 Alpine
- `migrate` - One-shot Drizzle migration runner (`packages/db/Dockerfile`)
- `api` - Bun runtime serving Hono API (`apps/api/Dockerfile`)
- `worker` - Bun runtime running BullMQ workers (`apps/worker/Dockerfile`)
- `web` - Nginx Alpine serving static SPA (`apps/web/Dockerfile`)

**Reverse Proxy:**
- Caddy - TLS termination for `beta.prosbase.com`, proxies to web container
- Nginx (in web container) - Serves static files and proxies `/api/` to API container

**CI/CD:**
- GitHub Actions (`.github/workflows/deploy.yml`)
- Single `deploy` job: SSH into DO, git pull, `docker compose build`, run migrations, `docker compose up -d`
- No automated testing in CI pipeline

**Docker Build Strategy:**
- Multi-stage builds for API (build with Bun, run with Bun)
- Multi-stage build for web (build with Bun/Vite, serve with Nginx)
- Single-stage for worker (runs source directly)
- All Dockerfiles use `oven/bun:1` as base image

## Platform Requirements

**Development:**
- Bun >= 1.3.6
- Docker and Docker Compose (for local databases via `docker-compose.dev.yml`)
- Start: `bun run dev:db && bun run dev` or `bun run dev:all`

**Production:**
- DigitalOcean VPS with Docker + Docker Compose
- Domain: `beta.prosbase.com` (via Caddy TLS)
- Required secrets in `.env`: `POSTGRES_PASSWORD`, `MONGO_PASSWORD`, `RIOT_API_KEY`, `TWITCH_CLIENT_ID`, `TWITCH_OAUTH_TOKEN`, `VITE_GA_MEASUREMENT_ID`

---

*Stack analysis: 2026-03-29*
