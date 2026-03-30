# Prosbase v2.5

A League of Legends pro player tracking platform — leaderboards, probuilds, live games, and esports data.

## What's New in v2.5

### Performance Optimizations

- **N+1 query fix** in live game service — batch `inArray()` replaces 10 individual DB queries
- **Parallel async calls** across the API — `Promise.all()` replaces serial awaits in summoner checks, regional queries, and player page data fetching
- **Player page waterfall removed** — overview, live game, and records load concurrently instead of sequentially
- **Leaderboard pagination at DB level** — subquery with LIMIT/OFFSET instead of fetching all rows
- **Probuilds SELECT trimmed** — 47 columns reduced to 35
- **Perk icon lookup** — O(n) scan replaced with O(1) Map cache
- **Profile icons switched to DDragon CDN** — versioned and browser-cacheable
- **Image lazy loading** — `loading="lazy"` and explicit dimensions on probuild rows and champion icons
- **React.memo** added to `ProbuildRow` and `ChampionIcon` to prevent unnecessary re-renders
- **lodash-es fully removed** — replaced with native Array methods across 7 files

### Caching

- **30s Redis cache** on live game endpoints
- **Cache invalidation** on admin mutation routes (leaderboard, players, live data patterns)

### Security Hardening

- **Production startup guards** — API refuses to start without `ADMIN_PASSWORD` and `JWT_SECRET`
- **Safe JSON parsing** — `parseJsonBody()` wraps all `c.req.json()` calls in try-catch across 14 routes
- **NaN-safe number parsing** — `safeParseInt()` / `safeNumber()` on all admin route params
- **Limit clamping** — all admin GET routes cap at 200 results max

### Admin Dashboard

- **Manual player management** — full CRUD for creating/editing players outside Fandom sync
- **Player image uploads** — S3 (DigitalOcean Spaces) integration with sharp resizing
- **Summoner assignment** — link Riot accounts to pro players from the admin panel
- **Season/split management** — create and manage archive windows for rank snapshots
- **Pentakill curation** — manage pentakill events and highlight videos
- **Dashboard paging** — restored pagination on admin list views
- **Legacy redirects** — preserved old URL routes

### Esports Sync (Worker)

- **Split sync loops** — leagues, teams, and players sync independently for reliability
- **Fandom page IDs** — player identity now keyed on wiki page ID instead of name strings
- **Unicode slug support** — player slugs preserve non-ASCII characters correctly
- **Duplicate team slug handling** — suffixes appended to avoid collisions
- **Player name derivation** — falls back to cargo ID and legacy ID when roster name is missing
- **Fandom slug preservation** — manual player merges no longer overwrite wiki-sourced slugs
- **Progress logging** — sync steps now log progress for easier debugging

### UI/UX Improvements

- **Team detail roster** — split by role type, reuses leaderboard row components
- **Non-player role icons** — coaches, analysts, and streamers get distinct icons
- **Retired/deceased player handling** — retired players shown in public views, deceased players hidden
- **Filtered player placements** — correct ranking when filters are applied
- **Local ghost player fallback** — removes external dependency for placeholder images

### Deployment

- **Docker Compose** — added production S3/Spaces env passthrough to API container
- **Sharp runtime fix** — bundled linux sharp binary for containerized builds
- **Bun package store** preserved in runtime image for workspace dependency resolution

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Runtime | Bun |
| Monorepo | Turborepo |
| API | Hono.js |
| Frontend | React + Vite + Tailwind CSS |
| Database | PostgreSQL (Drizzle ORM) |
| Match Data | MongoDB |
| Cache/Queue | Redis + BullMQ |
| Riot API | twisted |
| Esports Data | Fandom Wiki CargoExport |
| Streams | Twitch API |
| Media | DigitalOcean Spaces (S3) |

## Getting Started

```bash
# Install dependencies
bun install

# Start databases (requires Docker)
bun run dev:db

# Start all dev servers (API + Web + Worker)
bun run dev
```

| Service | URL |
|---------|-----|
| Web | http://localhost:3000 |
| API | http://localhost:3001 |

### Environment Variables

Create a `.env` file in the project root:

```env
# Riot API
RIOT_API_KEY=your-key-here

# Database
DATABASE_URL=postgresql://prosbase:prosbase@localhost:5432/prosbase
MONGODB_URI=mongodb://localhost:27017/prosbase
REDIS_URL=redis://localhost:6379

# Admin
ADMIN_PASSWORD=your-admin-password
JWT_SECRET=your-jwt-secret

# Twitch (optional)
TWITCH_CLIENT_ID=
TWITCH_OAUTH_TOKEN=

# DigitalOcean Spaces (optional, for image uploads)
DO_SPACES_BUCKET=
DO_SPACES_REGION=
DO_SPACES_ENDPOINT=
DO_SPACES_PUBLIC_URL=
DO_SPACES_KEY=
DO_SPACES_SECRET=
```

### Admin Panel

Navigate to `/dashboard/login` and enter your `ADMIN_PASSWORD` to access the admin panel.

## Project Structure

```
prosbase-v2/
├── apps/
│   ├── api/          # Hono API server
│   ├── web/          # React SPA (Vite)
│   ├── worker/       # BullMQ job workers
│   ├── desktop/      # Electron app (stub)
│   └── overlay/      # OBS overlay (stub)
├── packages/
│   ├── db/           # Drizzle schema + migrations
│   ├── match-db/     # MongoDB match storage
│   ├── riot-api/     # Riot API client wrapper
│   ├── types/        # Shared TypeScript types
│   └── ui/           # Shared UI components
└── docker-compose.dev.yml
```
