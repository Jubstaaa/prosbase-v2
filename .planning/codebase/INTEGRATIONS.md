# External Integrations

**Analysis Date:** 2026-03-29

## APIs & External Services

**Riot Games API:**
- Purpose: Core data source - summoner profiles, match history, live game data, league standings
- SDK: `twisted` ^1.72.2 (provides `LolApi` and `RiotApi` classes with built-in rate limiting)
- Client wrapper: `packages/riot-api/src/client.ts`
- API functions: `packages/riot-api/src/index.ts`
- Auth: `RIOT_API_KEY` env var (format: `RGAPI-xxx`)
- Endpoints used:
  - Account API: `getByRiotId()`, `getByPUUID()` - Player identity resolution
  - Summoner API: `getByPUUID()` - Summoner profile data
  - League API: `getChallengerLeaguesByQueue()`, `getGrandMasterLeagueByQueue()`, `getMasterLeagueByQueue()`, `byPUUID()` - Ranked standings
  - Match V5 API: `list()`, `get()`, `timeline()` - Match history and detailed match data
  - Spectator V5 API: `activeGame()` - Live game detection
- Rate limiting: Handled by `twisted` SDK (`rateLimitRetry: true`, 1 retry attempt)
- Timeout: 15 seconds per request
- Regions supported: BR, EUNE, EUW, JP, KR, LAN, LAS, NA, OCE, RU, TR, VN, TW, SG, PH, TH, ME

**Twitch Helix API:**
- Purpose: Check live stream status and viewer counts for pro players
- Client: Native `fetch()` (no SDK)
- Implementation: `apps/worker/src/workers/stream-status.ts`
- Auth: `TWITCH_CLIENT_ID` + `TWITCH_OAUTH_TOKEN` env vars (Bearer token auth)
- Endpoint: `https://api.twitch.tv/helix/streams` (batched by 100 usernames)
- Polling interval: Every 2 minutes via BullMQ scheduler
- Data cached in Redis key `streams:live` with 300s TTL

**Leaguepedia / LoL Fandom Wiki (Cargo API):**
- Purpose: Esports data - teams, players, leagues, rosters, player images, social links
- Client: Native `fetch()` with custom retry logic (5 attempts, exponential backoff)
- Implementation: `apps/worker/src/workers/esports-sync.ts`
- Base URL: `https://lol.fandom.com`
- Endpoint: `Special:CargoExport` (MediaWiki Cargo extension)
- User-Agent: `ProsbaseV2/1.0 (esports-stats-platform; github.com/prosbase)`
- Request delay: 3 seconds between paginated requests
- Rate limit handling: Exponential backoff on HTTP 429 (30s base, up to 5 minutes)
- Tables queried:
  - `Leagues` - League metadata (name, region, level)
  - `Teams` - Team profiles, logos, social links
  - `TournamentRosters,Tournaments` (joined) - Team-league relationships
  - `PlayerImages` - Player profile photos
  - `Players` - Player profiles, social links, nationalities
- Sync frequency: On startup + every 24 hours
- Auth: None required (public API)

**Riot Data Dragon (DDragon):**
- Purpose: Static game assets (champion icons, item icons, spell icons, runes)
- SDK: `@lolmath/ddragon` ^2.0.4
- Client-side usage: `apps/web/src/lib/ddragon.ts`
- Build-time usage: `apps/web/scripts/generate-seo.ts` (champion list for sitemap)
- Base URL: `https://ddragon.leagueoflegends.com`
- Version detection: Auto-fetches latest from `/api/versions.json`
- Auth: None required (public CDN)

**Community Dragon:**
- Purpose: Profile icon images (higher quality than DDragon)
- Client-side usage: `apps/web/src/lib/ddragon.ts` (`getProfileIconUrl()`)
- Base URL: `https://raw.communitydragon.org/latest/`
- Auth: None required (public CDN)

**Wikia/Fandom Image CDN:**
- Purpose: Team logos and player photos sourced from Leaguepedia
- Implementation: `apps/worker/src/workers/esports-sync.ts` (`wikiImageUrl()`, `resolveImageUrls()`)
- URL pattern: `https://static.wikia.nocookie.net/lolesports_gamepedia_en/images/{hash[0]}/{hash[0:2]}/{filename}`
- Hash method: MD5 of normalized filename (MediaWiki image path convention)
- Fallback: MediaWiki `imageinfo` API for batch URL resolution

## Data Storage

**Databases:**
- PostgreSQL 17
  - Connection: `DATABASE_URL` env var
  - Client: Drizzle ORM over `postgres` (postgres.js) driver
  - Connection setup: `packages/db/src/connection.ts`
  - Schema: `packages/db/src/schema/` (8 schema files)
  - Tables: players, teams, leagues, summoners, matches, match_info, streams, archives, player_social_links, player_nationalities, team_social_links, team_leagues, pentakill_videos, seasons, splits, split_region_windows
  - Migrations: Drizzle Kit (`drizzle-kit push` in production, `drizzle-kit generate/migrate` for dev)

- MongoDB 8
  - Connection: `MONGODB_URL` env var
  - Client: Native MongoDB driver (no ODM)
  - Connection setup: `packages/match-db/src/client.ts`
  - Database: `prosbase`
  - Collection: `match_timeline_events`
  - Indexes: `match_id`, `match_info_id`, `patch`, `created_at` (TTL: 90 days)

**Caching:**
- Redis 7
  - Connection: `REDIS_URL` env var
  - Client: `ioredis` ^5.10.1
  - API caching: `apps/api/src/middleware/cache.ts` - URL-based cache keys with configurable TTL
  - Data caching: `apps/worker/src/data-redis.ts` - Worker writes cached data (e.g., `streams:live`)
  - Queue backend: BullMQ uses Redis for job storage and scheduling
  - Cache invalidation: Pattern-based key deletion via `invalidatePattern()` in `apps/api/src/middleware/cache.ts`

**File Storage:**
- None - All images are served from external CDNs (DDragon, Community Dragon, Wikia)
- Static web assets served from Nginx container

## Authentication & Identity

**Admin Authentication:**
- Custom implementation (no external auth provider)
- Implementation: `apps/api/src/middleware/auth.ts`
- Login: Password-based (`ADMIN_PASSWORD` env var, defaults to `prosbase-admin-2024`)
- Token: Custom SHA-256 HMAC token (not standard JWT) stored in `admin_token` cookie
- Token expiry: 7 days
- Secret: `JWT_SECRET` env var (defaults to `prosbase-jwt-secret-key`)
- Protected routes: All `/api/admin/*` endpoints use `adminAuth` middleware
- No user authentication - The platform is public-facing with read-only data for visitors

## Monitoring & Observability

**Error Tracking:**
- None - No Sentry, Bugsnag, or similar service detected

**Logs:**
- Console-based logging throughout (`console.log`, `console.error`)
- Hono logger middleware: `apps/api/src/index.ts` (`logger()` from `hono/logger`)
- Worker logging: Prefixed with worker/component name (e.g., `[StreamStatus]`, `[Sync]`, `[CargoExport]`)
- BullMQ job lifecycle logging: `failed`, `completed`, `active` events in `apps/worker/src/index.ts`

**Analytics:**
- Google Analytics 4 (client-side only)
- SDK: `react-ga4` ^3.0.1
- Config: `VITE_GA_MEASUREMENT_ID` env var (build-time)
- Init: `apps/web/src/main.tsx` (`setupGoogleAnalytics()`)

## CI/CD & Deployment

**Hosting:**
- DigitalOcean VPS (single server)
- Server path: `/opt/prosbase`
- Domain: `beta.prosbase.com`

**CI Pipeline:**
- GitHub Actions (`.github/workflows/deploy.yml`)
- Trigger: Push to `main` branch
- Steps: SSH to server, git pull, Docker Compose build + deploy
- No test step, no linting step, no type-checking step

**Deployment Process:**
1. Push to `main` triggers GitHub Action
2. SSH into DigitalOcean VPS
3. `git fetch origin main && git reset --hard origin/main`
4. `docker compose build` (builds all containers)
5. `docker compose run --rm migrate` (runs Drizzle Kit push)
6. `docker compose up -d --remove-orphans` (starts/restarts services)
7. `docker image prune -f` (cleanup)

## Environment Configuration

**Required env vars (production):**
- `DATABASE_URL` - PostgreSQL connection string
- `MONGODB_URL` - MongoDB connection string
- `REDIS_URL` - Redis connection string
- `RIOT_API_KEY` - Riot Games API key
- `TWITCH_CLIENT_ID` - Twitch application client ID
- `TWITCH_OAUTH_TOKEN` - Twitch OAuth bearer token
- `ADMIN_PASSWORD` - Admin dashboard login password
- `JWT_SECRET` - Token signing secret
- `POSTGRES_PASSWORD` - Used in Docker Compose for PostgreSQL
- `MONGO_PASSWORD` - Used in Docker Compose for MongoDB

**Optional env vars:**
- `VITE_GA_MEASUREMENT_ID` - Google Analytics measurement ID (build-time)
- `VITE_API_URL` - API URL override for frontend (defaults to `/api` in production, `http://localhost:3001/api` in dev)
- `CORS_ORIGIN` - CORS allowed origin (defaults to `http://localhost:3000`)
- `PORT` - API server port (defaults to `3001`)
- `SITE_URL` - Used in sitemap generation (defaults to `https://prosbase.com`)

**Secrets location:**
- `.env` file at project root (excluded from git)
- GitHub Actions secrets: `DO_HOST`, `DO_SSH_KEY`
- Docker Compose interpolates from host `.env` file

**Reference:**
- `.env.example` documents the core required variables

## Webhooks & Callbacks

**Incoming:**
- None detected - No webhook endpoints exposed

**Outgoing:**
- None detected - No outbound webhook calls

## Background Job Queues

**Framework:** BullMQ ^5.71.0 via Redis

**Queue definitions:** `apps/worker/src/queues/index.ts`

**Scheduled Jobs:**
| Queue | Interval | Purpose |
|-------|----------|---------|
| `leaderboard-update` | 5 min | Refresh ranked leaderboard data |
| `match-collection` | 10 min | Collect new match IDs for tracked summoners |
| `ghost-discovery` | 10 min | Discover unidentified high-elo accounts |
| `name-change` | 30 min | Detect summoner name/tag changes |
| `summoner-refresh` | 10 sec | Refresh summoner rank/LP data |
| `stream-status` | 2 min | Poll Twitch for live stream status |
| `season-archive` | 6 hr | Archive seasonal data |

**Non-scheduled:**
| Worker | Trigger | Purpose |
|--------|---------|---------|
| `match-process` | Triggered by match-collection | Process collected match data |
| `esports-sync` | Startup + 24h interval | Full sync from Leaguepedia Cargo API |

---

*Integration audit: 2026-03-29*
