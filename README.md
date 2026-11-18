# Prosbase

A League of Legends pro player tracking platform: leaderboards, probuilds, live games and esports data.

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Runtime / package manager | Bun |
| Monorepo | Bun workspaces + Turborepo |
| API | Hono |
| Web | React + Vite + Tailwind CSS + HeroUI |
| Database | PostgreSQL (Drizzle ORM) |
| Match data | MongoDB |
| Cache / queues | Redis + BullMQ |
| Riot API | twisted |
| Esports data | lolesports.com feeds, Fandom wiki |
| Media | DigitalOcean Spaces (S3) |
| Desktop | Tauri (Rust + React) |

## Project Structure

```
prosbase-v2/
├── apps/
│   ├── api/          # Hono API server
│   ├── web/          # React SPA (Vite); also serves the OBS overlay at /stream-overlay
│   ├── worker/       # BullMQ workers, run as three processes (see below)
│   └── desktop/      # PROSBASE Stream Manager (Tauri, Windows)
├── packages/
│   ├── db/           # Drizzle schema and Postgres connection
│   ├── match-db/     # MongoDB match storage
│   ├── riot-api/     # Riot API client wrapper
│   ├── lolesports/   # lolesports.com client, live-frame parsing, win model
│   ├── types/        # Shared TypeScript types
│   └── ui/           # Shared constants and helpers
├── scripts/          # Desktop version bump, k6 load test
├── docker-compose.dev.yml      # Local Postgres, Mongo, Redis
├── docker-compose.yml          # Production stack
└── docker-compose.preview.yml  # Review environment for a preview/* branch
```

The worker runs as three processes, each with its own entry point in `apps/worker/src`:

| Entry | Production service | Does |
|-------|--------------------|------|
| `index.ts` | `worker` | Schedulers, leaderboard, match collection, summoner refresh, stream status, esports and stats sync |
| `match.ts` | `match-worker` | Turns collected match ids into probuilds |
| `esports.ts` | `esports-worker` | Polls lolesports.com for schedule and live games, records games |

## Getting Started

```bash
bun install

# Environment: copy the example, then link it into the apps that read it
cp .env.example .env
ln -s ../../.env apps/api/.env
ln -s ../../.env apps/web/.env
ln -s ../../.env apps/worker/.env

# Postgres, Mongo and Redis (requires Docker)
bun run dev:db

# Create the schema
cd packages/db && DATABASE_URL=postgresql://prosbase:prosbase@localhost:5432/prosbase bun run db:push && cd ../..

# API + web + main worker
bun run dev
```

| Service | URL |
|---------|-----|
| Web | http://localhost:3000 |
| API | http://localhost:3001 |
| Desktop dev server | http://localhost:3003 |

`bun run dev` starts only the main worker. Run the other two when you need them:

```bash
cd apps/worker
bun run src/match.ts
bun run src/esports.ts
```

### Commands

| Command | Does |
|---------|------|
| `bun run dev` | API, web and main worker in watch mode |
| `bun run dev:db` | Start the local databases |
| `bun run dev:all` | `dev:db` then `dev` |
| `bun run dev:desktop` | Desktop app in dev mode (needs Rust and the Tauri CLI) |
| `bun run test` | Run the test suite (`bun test`) |
| `bun run type-check` | Type-check every workspace |
| `bun run release:desktop` | Bump, tag and release the desktop app |

### Environment Variables

Every variable the code and the compose files read is listed, with comments, in [`.env.example`](.env.example). The API refuses to start without `ADMIN_PASSWORD` and `JWT_SECRET`; `DATABASE_URL`, `MONGODB_URL`, `REDIS_URL` and `RIOT_API_KEY` are needed for anything useful. The review environment has its own list in [`.env.preview.example`](.env.preview.example).

### Admin Panel

Go to `/dashboard/login` and enter `ADMIN_PASSWORD`.

## Deployment

- **Production**: a push to `main` runs tests and type-check, then `.github/workflows/deploy.yml` builds the images on the droplet and swaps the containers (`docker-compose.yml`).
- **Schema**: there are no migration files. The `migrate` service applies the Drizzle schema with `drizzle-kit push` on every deploy.
- **Preview**: a push to a `preview/*` branch deploys that branch to a single review slot (`.github/workflows/preview.yml`, `docker-compose.preview.yml`). It reads production data through read-only roles.
- **Desktop**: a `desktop-v*` tag builds the Windows installers and publishes a GitHub release (`.github/workflows/desktop-release.yml`). See [`apps/desktop/README.md`](apps/desktop/README.md).
