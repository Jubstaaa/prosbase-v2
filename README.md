# Prosbase

Prosbase tracks League of Legends pro players. [prosbase.com](https://prosbase.com) shows solo-queue leaderboards of pros, their accounts and ranks, probuilds (the items and skill orders pros play), live games, pentakills, Twitch streams, and esports schedules, live games and standings. Background workers collect the data from the Riot API, the lolesports.com feeds, Leaguepedia and Twitch. Admins manage players and accounts in `/dashboard`. A Windows desktop app, the PROSBASE Stream Manager, lets a streamer spectate pro games chosen by Twitch chat, with an OBS overlay served by the web app. Everything runs in production on one Docker host behind Cloudflare.

- [Getting started](#getting-started)
- [Architecture](#architecture)
- [Repository map](#repository-map)
- [Development](#development)
- [Deployment](#deployment)
- [Desktop app](#desktop-app)
- [Troubleshooting](#troubleshooting)
- [License](#license)

## Getting started

### Prerequisites

- **Bun 1.4.4** exactly, the version in `package.json` `packageManager`. The Docker images and CI use the same one, and the pin is deliberate (see [Bun version](#contributing)). If your global Bun is different, prefix commands with `bunx bun@1.4.4`, for example `bunx bun@1.4.4 install`.
- **Docker** with Compose v2, for the local datastores.
- **Git**.
- Free local ports 3000 (web), 3001 (API), 55432 (Postgres), 56379 (Redis), 57017 (Mongo). The datastores deliberately avoid the standard ports, so a Homebrew Postgres or Redis can keep running; all of them can be moved (see [Troubleshooting](#troubleshooting)).
- **Desktop app only**: Rust stable (`rustup`) and Windows 10+ to build installers; macOS works for development. The Tauri CLI comes with `bun install` (`@tauri-apps/cli` in `apps/desktop`), so nothing else is installed with cargo.

### Quick start

About five minutes on a machine that already has Bun and Docker:

```bash
bun install

# Environment: copy the example, then link it into the apps that read it
cp .env.example .env
ln -s ../../.env apps/api/.env
ln -s ../../.env apps/web/.env
ln -s ../../.env apps/worker/.env

# Postgres, Mongo and Redis in Docker on ports 55432, 57017 and 56379; waits until they are healthy
bun run dev:db

# pg_trgm extension and the Drizzle schema; one run is enough, also on an empty database
bun run db:setup

# API + web + main worker in watch mode
bun run dev
```

| Service            | URL                                                                                                                           |
| ------------------ | ----------------------------------------------------------------------------------------------------------------------------- |
| Web                | http://localhost:3000                                                                                                         |
| API                | http://localhost:3001 (`/api/health`)                                                                                         |
| Admin panel        | http://localhost:3000/dashboard/login                                                                                         |
| Desktop dev server | http://localhost:3003 (`bun run dev:desktop`; logs in to production, read the [desktop README](apps/desktop/README.md) first) |

`.env.example` works as it is copied: every secret in it is a dev-only placeholder (never use them in production; the API refuses the example `JWT_SECRET` when `NODE_ENV=production`).

The site is empty at this point: the local database starts with no data and nothing is seeded. The next section fills it, and the main worker starts importing Leaguepedia data on its own right away.

### Getting data locally

**Esports, no key needed.** The esports worker reads the public lolesports.com feeds and needs only Redis, plus Postgres to record finished series:

```bash
cd apps/worker
bun run src/esports.ts
```

Within about two minutes (measured, it will vary) `/esports` shows the schedule and any live games. Set `ESPORTS_RECORD=false` to poll without writing to Postgres.

**Riot data needs a development key.** Sign in at [developer.riotgames.com](https://developer.riotgames.com) and copy the development API key into `RIOT_API_KEY` in `.env`. A development key expires after 24 hours and has low rate limits, so expect slow progress and renew it daily. With the `RGAPI-xxx` placeholder the main worker starts, but every Riot call fails with 401 or 403.

**Players and teams come from Leaguepedia.** The main worker's Leaguepedia sync starts 5 seconds after `bun run dev` and runs leagues, teams, team-league links and players in that order (then once a day). Measured on an empty database (it will vary): leagues within half a minute, teams after 5 to 10 minutes (it logs its progress about once a minute), then team-league links and players about a minute or two apart; Leaguepedia's own rate limits and outages can stretch this. It needs no Riot key, so it runs even with the placeholder. Restarting the worker starts the sequence again from leagues. If teams fail, team-league links and players are skipped for that run rather than written against a half-filled teams table, and a step that has not succeeded for two days logs a warning on each run.

**Link Riot accounts to players.** Log in at `/dashboard/login` with `ADMIN_PASSWORD` from `.env`. Under **Summoners** (`/dashboard/assign`), add an account by Riot ID and assign it to a player; players missing from Leaguepedia can be created under **Players**. Adding an account looks it up at Riot, so the API needs `RIOT_API_KEY` too. The main worker then picks the accounts up: summoner refresh updates ranks, match collection queues their recent ranked games every 5 minutes, and the leaderboard job fetches the Challenger, Grandmaster and Master ladders.

**Probuilds** need the match worker as well, which turns queued match ids into probuild rows:

```bash
cd apps/worker
bun run src/match.ts
```

### Environment variables

Every variable is listed, with comments, in [`.env.example`](.env.example); the defaults match `docker-compose.dev.yml`. The API and each worker validate their environment with zod at startup and exit with `Invalid API environment` or `Invalid worker environment` and the missing keys. An empty value counts as unset.

| Process        | Required                                                      | Reads in addition (optional, empty = feature off)                                                                                                                                                      |
| -------------- | ------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| API            | `ADMIN_PASSWORD`, `JWT_SECRET`, `DATABASE_URL`, `MONGODB_URL` | `REDIS_URL`, `CACHE_REDIS_URL`, `PORT`, `CORS_ORIGIN`, `SITE_URL`, `LOG_LEVEL`, `OVERLAY_KEY`, `ADMIN_TOTP_SECRET`, `RIOT_API_KEY`, `LOLESPORTS_API_KEY`, `PROFILE_DISCORD_WEBHOOK_URL`, `DO_SPACES_*` |
| Main worker    | `DATABASE_URL`, `RIOT_API_KEY`                                | `REDIS_URL`, `CACHE_REDIS_URL`, `LOG_LEVEL`, `TWITCH_CLIENT_ID`, `TWITCH_OAUTH_TOKEN`                                                                                                                  |
| Match worker   | `DATABASE_URL`, `MONGODB_URL`, `RIOT_API_KEY`                 | `REDIS_URL`, `LOG_LEVEL`                                                                                                                                                                               |
| Esports worker | `DATABASE_URL`, unless `ESPORTS_RECORD=false`                 | `REDIS_URL`, `SITE_URL`, `LOG_LEVEL`, `LOLESPORTS_API_KEY`, `ESPORTS_DISCORD_WEBHOOK_URL`                                                                                                              |
| Web (build)    | none                                                          | `VITE_API_URL` (default `http://localhost:3001/api`), `VITE_GA_MEASUREMENT_ID`; `generate:robots` reads `SITE_URL`; `apps/web/server/env.ts` validates `API_ORIGIN`, `SITE_URL`, `PORT`                |

`REDIS_URL` defaults to `redis://localhost:56379` (the dev Redis). `RIOT_API_KEY` is optional for the API process, but its live-game lookups and admin account lookups fail without it. Production-only values (`POSTGRES_*`, `MONGO_PASSWORD`, `TUNNEL_TOKEN`, `BACKUP_*`) are described in `.env.example` and [Deployment](#deployment).

## Architecture

```mermaid
flowchart LR
    subgraph sources [External sources]
        riot[Riot API]
        lolesports[lolesports.com feeds]
        leaguepedia[Leaguepedia Cargo]
        twitch[Twitch Helix]
    end

    subgraph workers [apps/worker]
        main[worker<br/>index.ts]
        match[match-worker<br/>match.ts]
        esports[esports-worker<br/>esports.ts]
    end

    pg[(Postgres)]
    mongo[(MongoDB)]
    redis[(Redis<br/>queues + shared data)]
    cache[(cache-redis<br/>response cache)]

    api[API<br/>apps/api]
    web[Web SPA + server<br/>apps/web]
    overlay[OBS overlay<br/>/stream-overlay]
    desktop[Desktop app<br/>apps/desktop]

    riot --> main
    riot --> match
    leaguepedia --> main
    twitch --> main
    lolesports --> esports

    main --> pg
    main --> redis
    main -. invalidates .-> cache
    redis -- match-process jobs --> match
    match --> pg
    match --> mongo
    esports --> redis
    esports -- recorded series, win model --> pg

    pg --> api
    mongo --> api
    redis --> api
    api <--> cache
    riot -- live game lookups --> api
    lolesports -- event details, standings --> api

    api --> web
    web --> overlay
    desktop -- /api/live, /api/overlay/state --> api
```

### Processes

| Process          | Entry point                  | Production service | Talks to                                                                   |
| ---------------- | ---------------------------- | ------------------ | -------------------------------------------------------------------------- |
| API              | `apps/api/src/index.ts`      | `api`              | Postgres, Mongo, Redis, cache-redis, Riot API, lolesports, Spaces, Discord |
| Main worker      | `apps/worker/src/index.ts`   | `worker`           | Postgres, Redis, cache-redis, Riot API, Leaguepedia, Twitch                |
| Match worker     | `apps/worker/src/match.ts`   | `match-worker`     | Postgres, Mongo, Redis (queue), Riot API                                   |
| Esports worker   | `apps/worker/src/esports.ts` | `esports-worker`   | Redis, Postgres (recording), lolesports, Discord                           |
| Web server       | `apps/web/server/index.ts`   | `web`              | API (proxies `/api`, `/sitemap.xml` and `/sitemaps/*.xml`)                 |
| Schema migration | `packages/db/Dockerfile`     | `migrate`          | Postgres, as the owner role; runs once per deploy and exits                |

- **Main worker**: BullMQ jobs on schedules plus two interval loops that sync esports entities and game stats from Leaguepedia. Riot calls go through `packages/riot-api`.
- **Match worker**: consumes the `match-process` queue the match collection fills, fetches each match and its timeline, and writes participants to Postgres and the timeline events to Mongo.
- **Esports worker**: polls lolesports.com for the schedule, live games and frames, and publishes them to Redis for the API. It also records finished series into Postgres, retrains the win-probability model and posts "match is live" to Discord.
- **API** (Hono): serves `/api/*` from Postgres, Mongo and the worker-written Redis keys, caches public responses in `cache-redis`, and runs the admin endpoints behind a JWT.
- **Web**: a React SPA (Vite). In production `apps/web/server` serves the build, proxies `/api` (and the sitemaps the API builds) to the API and does the host redirects. The OBS overlay is the `/stream-overlay` route.
- **Desktop** (Tauri): always talks to the production API (`/api/live/*`, `/api/overlay/state`, `/api/admin/login`).
- **Production topology**: Cloudflare, then a tunnel (`cloudflared`), then `web`, then `api`. No public host port. Deploys never touch the datastores.

The three worker processes share one image and one codebase and differ only in the entry point. They are separate so that a memory-heavy job in the main worker cannot stall match processing into BullMQ lock expiry, and so that the unofficial lolesports polling stays apart from the Riot API work.

### Queues and schedules

The main worker registers BullMQ job schedulers on startup (`upsertJobScheduler`, so a restart does not duplicate them) and adds one immediate leaderboard and summoner-refresh run. Completed jobs are kept for an hour (at most 50), failed ones for a day (at most 100).

| Queue                | Every     | Consumer     | Does                                                                                                                                                           |
| -------------------- | --------- | ------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `leaderboard-update` | 5 min     | main worker  | Reads the Challenger, Grandmaster and Master solo-queue ladders per region, stores new accounts, drops cached leaderboard responses                            |
| `summoner-refresh`   | 10 s      | main worker  | Refreshes ranks for a batch of accounts and, less often, their Riot ID; follows region transfers                                                               |
| `match-collection`   | 5 min     | main worker  | Lists recent ranked match ids for accounts linked to a player and enqueues each on `match-process`                                                             |
| `match-process`      | on demand | match worker | Fetches a match and its timeline; writes participants to Postgres and timeline events to Mongo. 3 attempts, exponential backoff from 30 s; concurrency 3       |
| `ghost-discovery`    | 10 min    | main worker  | Finds high-elo accounts that keep appearing in pros' games but are not linked to a player                                                                      |
| `stream-status`      | 2 min     | main worker  | Asks Twitch Helix which linked streams are live and writes `streams:live` to Redis; skips when the Twitch keys are unset                                       |
| `season-archive`     | 6 h       | main worker  | When a region's window of the current split (set in `/dashboard/seasons`) has ended, archives each account's peak rank, ranks the archive and resets the peaks |

The match id is the `match-process` job id, so a match that is still queued or running is never added twice.

Work that is not a BullMQ job runs in guarded interval loops: a tick is skipped while the previous run is still going, and a run that throws is logged and the loop carries on.

| Loop                                              | Process        | Every                                         | Does                                                                                                                                                                                                                                                  |
| ------------------------------------------------- | -------------- | --------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Leaguepedia leagues, teams, team-leagues, players | main worker    | 24 h, first run 5 s after boot, in that order | Imports and updates esports entities from Leaguepedia's Cargo API. Team-leagues and players only run once teams are stored. The last success per step is kept in Redis (`esports-sync:last-success`); each run warns about a step older than two days |
| Leaguepedia stats                                 | main worker    | 6 h, first run after 90 s                     | Pulls recent pro game scoreboards into `scoreboard_players`                                                                                                                                                                                           |
| `esports-schedule`                                | esports worker | 1 min                                         | Schedule of tracked leagues plus `getLive`; announces newly live matches on Discord                                                                                                                                                                   |
| `esports-live`                                    | esports worker | 10 s                                          | Live snapshots and game events of running games; stops recording a game's events after 90 failed polls in a row (about 15 min), and stays stopped while the schedule still lists it as live                                                           |
| `esports-catalog`                                 | esports worker | 6 h                                           | Tournaments of the tracked leagues                                                                                                                                                                                                                    |
| `esports-recorder`                                | esports worker | 10 min                                        | Records finished series into `esports_games` and frames (off with `ESPORTS_RECORD=false`)                                                                                                                                                             |
| `esports-win-model`                               | esports worker | 24 h                                          | Retrains the live win-probability model and stores it only if it beats the baseline (off with `ESPORTS_RECORD=false`)                                                                                                                                 |

A manual run of the Leaguepedia entity sync lives in the worker package (`src/scripts/run-esports-sync.ts`). One-off data fixes are not kept in the repository once they have run; the git history has them.

### Caching

From the browser inwards:

1. **Cloudflare edge.** The API's cache middleware sets `Cache-Control: public, max-age=N, s-maxage=N, stale-while-revalidate=60` on cacheable responses and reduces `Vary` to `Accept-Encoding` (CORS would otherwise add `Vary: Origin`, which stops Cloudflare from caching). Routes behind auth use an edge TTL of 0, which sends `private, no-store`; every admin response is `no-store`.
2. **cache-redis.** The same middleware stores the response body under a key built from the path and an allow-list of query parameters, sorted, so unknown parameters cannot mint new keys. TTLs are per route, from 30 s (live game, streams) to an hour (static game data). It is a separate Redis with `allkeys-lru`, so a traffic spike evicts cache entries instead of filling the `noeviction` Redis that queues depend on. Without `CACHE_REDIS_URL` it falls back to `REDIS_URL`.
3. **Worker-written Redis data.** The esports worker and the stream-status job write finished JSON to the main Redis with TTLs that outlive several missed runs, so a failed poll keeps serving the last good data instead of overwriting it with nothing.

After admin writes the API deletes the player-related cache patterns; the leaderboard job deletes cached leaderboard responses once fresh ranks are stored. Shared key names that one process writes and another reads live in `packages/shared` (`SHARED_REDIS_KEYS`) and `packages/lolesports` (`ESPORTS_KEYS`); production data sits under those exact strings, so they never change without a migration.

### Rate limiting

**Inbound (API).** `hono-rate-limiter` with its Redis store on the main Redis (`ratelimit:<name>:` keys), so limits hold across restarts and instances. The client key is `CF-Connecting-IP` only: production traffic arrives exclusively through the Cloudflare tunnel, and `X-Forwarded-For` is whatever the client sent.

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

**Outbound.** Riot API (`packages/riot-api`): twisted retries once on 429 and every call is raced against a 15 s timeout; jobs fan out in fixed-size groups (`chunk` plus `Promise.allSettled`), so one failed call does not drop the rest of a batch. Leaguepedia: every wiki request of the main worker goes through one queue spaced 3 s apart, with a 60 s timeout and up to 5 attempts; unbounded Cargo queries answer 503, so stats are pulled in bounded windows. lolesports: 8 s timeout per request, and the result is a tagged value (`ok`, `empty`, `disabled`, `error`) rather than a throw, so a poll can keep the last good data on any failure. Twitch: 10 s timeout per request.

### Logging and errors

Logging is pino, JSON on stdout, written synchronously so Docker's json-file driver keeps every line even when a process exits right after logging. Each line carries `service` and `module`, ISO time, and errors under `err` with their cause chain; URLs in fetch errors are redacted, since a Discord webhook URL is a secret. `LOG_LEVEL` (default `info`) is validated by both env schemas; `debug` adds a line per BullMQ job and per skipped loop tick. The API writes one `request` line per request, except `/api/health`. Outages (Redis connections, cache store, rate-limit store) are logged once when they start and once when they end, not once per request.

- **Fail fast at startup.** Each process parses its environment with zod (`apps/api/src/env.ts`, `apps/worker/src/runtime/env.ts`, `apps/web/server/env.ts`) and exits naming the missing or malformed keys. A malformed `ADMIN_TOTP_SECRET` also stops the API, so the deploy's health check rolls the release back.
- **Validate at the boundary.** API request bodies and strict queries go through zod (`@hono/zod-validator`) and answer `400` with the first failing field. Public list routes parse leniently and fall back to defaults.
- **One error shape.** The API's `onError` turns an `HTTPException` into `{ "error": message }` with its status and logs anything else before answering `500 { "error": "Internal server error" }`. Expected failures throw the classes in `apps/api/src/lib/errors.ts` (see [apps/api](apps/api/README.md#errors)).
- **Degrade on optional infrastructure.** A cache outage serves uncached responses; cache invalidation after a committed write never rejects; optional features (Twitch, Spaces uploads, Discord, the overlay) switch themselves off when their keys are empty.
- **Never swallow.** A `catch` rethrows, returns a typed failure the caller handles, or logs with `err`. Worker jobs that throw are logged by the worker supervisor and retried by BullMQ where they have attempts.
- **Liveness.** Worker containers are healthy only while their heartbeat file (written every 30 s) is fresh, which requires Redis to answer and every consumer to run; it goes stale after 90 s. On SIGTERM a worker drains its consumers, then closes its connections, inside the 30 s grace period.

### Where data lives

| Store                                    | Holds                                                                                                                                                                                                                                  | Written by                                         |
| ---------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------- |
| **Postgres** (`packages/db`, Drizzle)    | Players, teams, leagues, summoners (accounts, ranks, name changes), match lists and per-participant match info (probuilds), season and split archives, profile requests, Leaguepedia scoreboards, esports games, frames and win models | Main and match worker, esports worker, API (admin) |
| **MongoDB** (`packages/match-db`)        | Match timeline events (item purchases, skill level-ups) in `match_timeline_events`, expiring after 90 days                                                                                                                             | Match worker                                       |
| **Redis** (`REDIS_URL`, noeviction)      | BullMQ queues; data one process writes for another: esports schedule, live games and snapshots (`esports:*`), live streams (`streams:live`); rate-limit counters; admin token revocations                                              | Workers, API                                       |
| **cache-redis** (`CACHE_REDIS_URL`, LRU) | API response cache only. Falls back to `REDIS_URL` when unset, as in local dev                                                                                                                                                         | API (workers only invalidate)                      |
| **DigitalOcean Spaces**                  | Uploaded player images                                                                                                                                                                                                                 | API (admin)                                        |

## Repository map

```
prosbase-v2/
├── apps/
│   ├── api/          # Hono API server, one folder per feature (see apps/api/README.md)
│   ├── web/          # React SPA (Vite), production server in server/, OBS overlay at /stream-overlay
│   ├── worker/       # Background jobs, run as three processes (worker, match-worker, esports-worker)
│   └── desktop/      # PROSBASE Stream Manager (Tauri 2: Rust + React, Windows)
├── packages/
│   ├── db/           # Drizzle schema, Postgres connection, Redis client factory, schema push scripts
│   ├── match-db/     # MongoDB client and the match timeline collection
│   ├── riot-api/     # Riot API client (twisted) with region mapping and timeouts
│   ├── lolesports/   # lolesports.com client, live-frame parsing, game events, win model
│   └── shared/       # Shared types plus small shared runtime code: logger, overlay schema, Redis keys, slugs, site URL, Data Dragon, Discord
├── scripts/          # Backup and restore, k6 load test, root bun test guard
├── docker-compose.dev.yml        # Local Postgres, Mongo, Redis
└── docker-compose.yml            # Production stack
```

Each workspace has its own README: [api](apps/api/README.md), [web](apps/web/README.md), [worker](apps/worker/README.md), [desktop](apps/desktop/README.md), [db](packages/db/README.md), [match-db](packages/match-db/README.md), [riot-api](packages/riot-api/README.md), [lolesports](packages/lolesports/README.md), [shared](packages/shared/README.md).

| Layer                     | Technology                                    |
| ------------------------- | --------------------------------------------- |
| Runtime / package manager | Bun                                           |
| Monorepo                  | Bun workspaces + Turborepo                    |
| API                       | Hono, zod                                     |
| Web                       | React, Vite, Tailwind CSS, HeroUI             |
| Database                  | PostgreSQL 17 (Drizzle ORM)                   |
| Match timelines           | MongoDB 8                                     |
| Queues, shared data       | Redis 7 + BullMQ                              |
| Riot API                  | twisted                                       |
| Esports data              | lolesports.com feeds, Leaguepedia (Cargo API) |
| Logging                   | pino (JSON on stdout)                         |
| Media                     | DigitalOcean Spaces (S3 API)                  |
| Desktop                   | Tauri 2 (Rust + React)                        |

## Development

### Everyday commands

Run from the repository root.

| Command                   | Does                                                                                                                |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| `bun run dev`             | API, web and main worker in watch mode (Turbo)                                                                      |
| `bun run dev:db`          | Start local Postgres (55432), Mongo (57017) and Redis (56379) and wait until they are healthy                       |
| `bun run dev:db:down`     | Stop the local datastores (data stays in Docker volumes)                                                            |
| `bun run dev:all`         | `dev:db` then `dev`                                                                                                 |
| `bun run db:setup`        | Install extensions, push the schema, apply the table settings; safe to re-run                                       |
| `bun run db:push`         | Push schema changes from `packages/db/src/schema` to the local database                                             |
| `bun run db:studio`       | Drizzle Studio on the local database                                                                                |
| `bun run test`            | Every workspace's tests (Turbo)                                                                                     |
| `bun run typecheck`       | Type-check every workspace                                                                                          |
| `bun run lint`            | ESLint every workspace and the root scripts                                                                         |
| `bun run format`          | Prettier, writing (`format:check` only reports, as CI does)                                                         |
| `bun run check`           | What CI runs: format check, lint, type-check, tests, builds, knip, `jscpd`, `depcruise`. Run it before opening a PR |
| `bun run dev:desktop`     | Desktop app in dev mode (Tauri CLI from npm); see the warning in the desktop README                                 |
| `bun run release:desktop` | Bump the desktop version and changelog (see [Releasing the desktop app](#releasing-the-desktop-app))                |

The two other worker processes run on their own: `cd apps/worker && bun run src/match.ts` or `bun run src/esports.ts`.

### Running two checkouts

`docker-compose.dev.yml` has a fixed project name, `prosbase-dev`, so every checkout (a second clone, a git worktree) uses the same containers and volumes unless told otherwise. That is usually what you want: one local database for all of them. To give a checkout datastores of its own, set a project name and three free ports in its `.env`, with the URLs to match, then run `bun run dev:db` there:

```bash
COMPOSE_PROJECT_NAME=prosbase-dev-2
POSTGRES_PORT=55433
MONGO_PORT=57018
REDIS_PORT=56380
DATABASE_URL=postgresql://prosbase:prosbase@localhost:55433/prosbase
MONGODB_URL=mongodb://localhost:57018/prosbase
REDIS_URL=redis://localhost:56380
```

Checkouts that keep the default project share one set of containers, so `bun run dev:db:down` in one stops them for all. The web dev server's port (3000) is fixed, so only one checkout runs `bun run dev` at a time; the API's port follows `PORT` in `.env`, but the web app expects it on 3001 unless `VITE_API_URL` and `CORS_ORIGIN` are changed to match.

### Testing

`bun run test` runs `bun test` in every workspace through Turbo. Tests need no `.env` and no running datastores: the API's test preload (`apps/api/src/test/setup.ts`) overwrites every service URL with a closed port, so a test that forgets a stub fails fast instead of reaching a real service. Tests live next to the code they cover as `*.test.ts`. Desktop hook tests that render React run on happy-dom.

CI runs more than `bun run check`; see [Contributing](#contributing).

### Contributing

The general process is in the [account-wide CONTRIBUTING](https://github.com/Jubstaaa/.github/blob/main/CONTRIBUTING.md); what follows is specific to this repository. Each rule exists because something broke, or would break, in this system.

- **Branches and pull requests.** Branch from `main` as `feat/...`, `fix/...`, `refactor/...`, `docs/...` or `chore/...`, one concern per pull request, and squash-merge once CI passes. The pull request title becomes the commit on `main`, so it must be a conventional commit (`type(scope): summary in the imperative`; scopes in use: `api`, `web`, `worker`, `desktop`, `db`, `logging`, `docker`, `deps`; breaking changes get `!` and a `BREAKING CHANGE:` footer). The desktop changelog is generated from these commits and the `title` check rejects a title that does not parse.
- **CI** (`.github/workflows/check.yml`) runs, in the `verify` job, lint, the Prettier check, type-check, tests, the web, desktop and API builds, knip, jscpd, dependency-cruiser, `bun audit`, Trivy, a shellcheck of the deploy scripts and the Bun version check. Pull requests that touch the Rust crate (`apps/desktop/src-tauri/`), the command contract fixtures (`apps/desktop/src/tauri/fixtures/`) or the `desktop-*` workflows add `cargo fmt --check`, `cargo clippy -D warnings`, `cargo test` and `cargo audit` on Windows (the `desktop` job). The `check` job is the single required status: it passes when `verify` succeeded and `desktop` succeeded or was skipped. Run `bun run check` locally first; Trivy runs locally with `bun run security:fs` if `trivy` is installed.
- **Lighthouse** (`.github/workflows/lighthouse.yml`) audits the live site every Monday at 06:00 UTC and on manual dispatch, with `apps/web/lighthouserc.production.json` (`bun run --cwd apps/web lighthouse:production`): home, champions, leaderboards and leagues. Pull requests cannot reproduce these pages, which come from the API's data, so the deployed site is audited. Below 0.9 for performance, 0.95 for accessibility or 1 for SEO fails the run; best practices only warns, because the Google Ads conversion tag sets a third-party cookie that Lighthouse marks down.
- **Duplication and dependency graph.** `.jscpd.json` fails above 0.1 % duplicated lines over source code (tests and fixtures excluded): remove a clone rather than raise the threshold. `.dependency-cruiser.ts` forbids import cycles, orphan modules, devDependencies in shipped code, packages missing from the importing workspace's `package.json` and unresolvable imports, and holds the layers: no app imports another app (the web may import only the API's `AppType` type), packages never import apps, the web and desktop never import `@prosbase/db`, `riot-api` or `match-db`, the web bundle never imports `apps/web/server`, and the API's `lib/` and `middleware/` never import a feature.
- **Editor.** Prettier and ESLint come from the shared `@jubstaa/config` presets (`prettier.config.ts` at the root, an `eslint.config.ts` per workspace: `react` for the web and desktop apps, `node` for the API and worker, `library` for the packages) plus `.editorconfig`. Lint runs with `--max-warnings 0`. VS Code offers the recommended extensions from `.vscode/extensions.json`.
- **Dependencies.** Renovate opens grouped weekly pull requests (Monday nights) for Bun packages, Cargo crates, GitHub Actions, the Bun base images and the `cloudflared` image. Datastore images (Postgres, Mongo, Redis) are upgraded by hand and switched off in `renovate.json`, because a changed datastore makes the deploy's guard stop. Keep the `@tauri-apps/*` npm packages and the Tauri crates on the same minor version; the Tauri CLI refuses a mismatch. Before writing generic code (validation, parsing, dates, retries, timeouts, chunking, rate limiting, crypto, UI primitives), use a dependency the workspace already has, then a Bun or platform built-in, then an established library.
- **Bun version.** Bun is pinned to 1.4.4 in `package.json` `packageManager` and in every `FROM oven/bun:` line of the Dockerfiles. Bun 1.3.6 leaked native memory in the long-running workers and 1.4.4 fixed it, so an upgrade needs a soak test: after it deploys, watch the workers' memory for a few hours and roll back if it climbs. Bump `packageManager` and every Dockerfile in one pull request; CI fails if they disagree, so Renovate's base-image pull requests need the `packageManager` bump added. A different local Bun can rewrite `bun.lock`: use `bunx bun@1.4.4 install`.
- **Database schema.** The schema lives in `packages/db/src/schema` and is applied with `drizzle-kit push` on every deploy. Because rollback must keep working against the newer schema, a release may only add: new tables, new nullable columns (or with a default), new indexes. Drops and renames ship one release after the code stopped using the old shape. Postgres extensions go in `packages/db/scripts/ensure-extensions.ts`, since push cannot install them. A new unique index over existing duplicates fails the deploy: clean the data first with a script run by hand (`packages/db/scripts/dedupe-match-info.ts` is the example). See [packages/db](packages/db/README.md).
- **API contract.** The API and the web deploy one after the other, open tabs keep running the previous bundle, and a rollback puts an older API in front of a newer client. Rename request fields additively (accept the old and the new name for one release, then drop the old one); a schema that silently drops an unknown field turns a stale name into "field left out". Where a field can only be renamed outright, make the schema strict (`z.strictObject`) so the stale name is a 400, as the admin manual-player body did (`summonerIds` became `puuids`). Change response shapes additively too: send the new field next to the old one for a release. An endpoint used only by the dashboard may change outright (as the admin lists did, `pagination` became `meta`) when the pull request says that every open `/dashboard` tab must be reloaded after the deploy and after a rollback.
- **Code.** Follow the conventions already in the workspace you change. Tests sit next to the code as `*.test.ts`, and a behaviour change comes with a test that fails without it. Comments explain why, never what. Group code by feature and keep it next to its only user; move it to a shared package when a second user appears. New environment variables go into the zod schema of the process that reads them and into `.env.example` with a comment; production ones also into `docker-compose.yml`.

### Versioning

Only the desktop app has version numbers: semver in `apps/desktop/src-tauri/tauri.conf.json`, with `apps/desktop/CHANGELOG.md` generated from conventional commits. The web app, API and workers deploy continuously from `main`; their version is the commit SHA.

## Deployment

A push to `main` runs the checks; if they pass, `.github/workflows/deploy.yml` deploys that exact commit to the droplet (`docker-compose.yml`). A push that changes only Markdown or desktop files does not deploy. Datastores are never recreated by a deploy. Commands in this section run on the production server unless they say otherwise; read a whole step before running it, since several stop the site or replace data.

- **Schema.** There are no migration files. The `migrate` service runs `packages/db/scripts/ensure-extensions.ts` and then `drizzle-kit push` on every deploy, diffing `packages/db/src/schema` against the live database. `ensure-extensions.ts` also sets `summoners_match_info` to analyze after 0.5% of its rows change (skipped on an empty database, applied on the next deploy). So SQL written anywhere else is never applied, a renamed column is a drop plus an add unless done in two deploys, and a unique index over existing duplicates fails the deploy.
- **Postgres client.** The apps use postgres.js 4 through Drizzle, which overrides the parsers for `timestamp`, `timestamptz` and `date` and the `jsonb` serializer; `packages/db/src/connection.test.ts` fails if an upgrade stops honouring that. postgres.js 4 lets the server type every parameter, so in raw SQL (`` sql`...` ``, `db.execute`) pass a timestamp as an ISO string (`date.toISOString()`), never a `Date`.
- **What a deploy does.** Builds the four images (`migrate`, `api`, `worker`, `web`) on GitHub's runners and pushes them to GHCR as `ghcr.io/jubstaaa/prosbase-v2/<image>:<commit SHA>`; the droplet never builds. On the droplet it takes a lock, checks that each datastore matches the compose file and that at least 4 GB is free under Docker's data root (if not, it stops before pulling and asks for `docker builder prune -af` and `docker image prune`; not `prune -a`, which also deletes the kept releases' images, including the `prosbase/*` releases built on the droplet before the move to GHCR, which exist nowhere else), then pulls the images with the job's own token. It takes a pre-migration dump when the schema changed, and always when there is no `.release` on the droplet (a failed dump then stops the deploy); the last two dumps are kept. It runs `migrate`, swaps the API and workers, then `web`, waits for the healthchecks, checks that no worker restarted within 20 seconds of the last swap, and requests `/api/health` through the web container. If the swap or any check after it fails, the previous release is restored automatically; a failure before the swap (pull, dump, migrate) leaves the running release untouched, though a failed migrate may have applied part of the schema. The droplet keeps the images of the last five releases (listed in `/opt/prosbase/.releases`); every release stays in GHCR. The web image is built with the repository variable `VITE_GA_MEASUREMENT_ID`, and the deploy fails when it is empty.
- **Datastore guard.** Postgres, Mongo, Redis and cache-redis are not recreated, started or changed by `deploy.yml`. If a running datastore container differs from `docker-compose.yml`, the deploy stops and nothing changes. Recreating a datastore is a deliberate step (`up` recreates only a service whose configuration changed):
    1. Take a dump: `sudo install -d -m 700 /var/backups/prosbase`, then `scripts/backup.sh`, or `docker compose exec -T postgres pg_dump -U prosbase -Fc prosbase > /var/backups/prosbase/pre-maintenance.dump`.
    2. `cd /opt/prosbase && git checkout --force --detach <commit of the failed run>`, so the compose files are the ones the run deploys.
    3. In a quiet window, one at a time: `docker compose up -d --no-deps --wait cache-redis`, then `mongo`, then `postgres` (a few seconds of database downtime; the app reconnects).
    4. Save Redis state, since the queues live only in memory: `docker compose exec redis redis-cli BGSAVE`, wait until `docker compose exec redis redis-cli INFO persistence` shows `rdb_bgsave_in_progress:0`, then `docker compose up -d --no-deps --wait redis`.
    5. Re-run the failed deploy from the Actions page.

### Rollback

Run the `Rollback Production` workflow (`.github/workflows/rollback.yml`) with an empty `sha` to go to the release deployed before the live one in `/opt/prosbase/.releases`, or with the full SHA of an earlier commit on `main` that has images: any commit deployed since images moved to GHCR (pushes that changed only Markdown or desktop files build none), or an older release `.releases` still lists, whose images exist only on the droplet. Images the droplet no longer keeps are pulled from GHCR, which has no retention policy yet. A rollback does not add its target to `.releases`, so after rolling back to a release pulled from GHCR, an empty `sha` refuses and asks for one. Then revert the bad commit on `main`, otherwise the next push deploys it again. Rollback changes no schema, which is why the additive-only schema rule matters: reverting a change that added columns leaves them in place, harmlessly; reverting a drop or rename is a manual database job. If the rolled-back release's compose datastore section differs from the running datastores, the next deploy refuses to run, as intended.

**Building on the droplet** (GHCR or Actions down). The compose file has no `build:` sections, so a hotfix is built by hand under the names it expects. In `/opt/prosbase`:

1. `exec 9>/var/lock/prosbase-droplet.lock && flock 9`, then `git fetch origin main && git checkout --force --detach <sha>`.
2. Stop `worker` and `match-worker` if memory is short (a build needs about 1 GB). `docker build -f packages/db/Dockerfile -t ghcr.io/jubstaaa/prosbase-v2/migrate:<sha> .`, the same for `apps/api` (`api`), `apps/worker` (`worker`) and `apps/web` (`web`, with `--build-arg VITE_GA_MEASUREMENT_ID=<the repository variable>`).
3. If the schema changed, take a dump first, then `RELEASE=<sha> docker compose run --rm --no-deps -T migrate`.
4. `RELEASE=<sha> docker compose up -d --no-deps --no-build --wait api worker match-worker esports-worker`, then the same for `web`.
5. Tag each image `:current`, then `echo <sha> > .release && echo <sha> >> .releases`, so the next deploy treats it as the previous release.

### Backups and restore

`scripts/backup.sh` dumps Postgres in custom format and archives the droplet's own configuration (`/opt/prosbase/.env`, the firewall script and its systemd unit, `/etc/prosbase`, the tunnel origin certificate in `/root/.cloudflared-preview`, `authorized_keys` and root's crontab). It encrypts both with `BACKUP_ENCRYPTION_KEY`, checks that each decrypts and lists, uploads them to `BACKUP_BUCKET`, and keeps the newest 14 uploads and the newest 2 local copies, counted separately for config, Postgres and Mongo. DigitalOcean's own droplet backups are off, so the config archive is what rebuilds the server state this repository does not hold. Mongo is included only with `BACKUP_MONGO=1`. Setup, once:

1. Create a private Spaces bucket. Set `BACKUP_BUCKET`, `BACKUP_ENCRYPTION_KEY` and optionally `BACKUP_KEY` and `BACKUP_SECRET` in `/opt/prosbase/.env`. Keep a copy of `.env` and the encryption key in a password manager; without the key the backups cannot be restored.
2. Run `sudo /opt/prosbase/scripts/backup.sh` by hand and check the upload appears in the bucket.
3. Install the schedule with `sudo crontab -e`: `15 3 * * * cd /opt/prosbase && scripts/backup.sh >> /var/log/prosbase-backup.log 2>&1`.
4. Run the restore test once before relying on the backups, after every backup change and once a quarter:

```bash
cd /opt/prosbase
sudo scripts/restore.sh test <object name from the bucket, e.g. prosbase-postgres-20261118T031500Z.dump.enc>
```

It restores into a throwaway `postgres:17` container and prints `players` and `summoners` counts beside production's; they should match, or the difference should be explained by data written after the dump.

**Restore into production** is destructive: it stops the app containers, replaces the database contents with the dump and starts the app again, losing anything written after the dump. Use it only after a failed release that cannot be rolled back, or after data loss.

```bash
cd /opt/prosbase
sudo CONFIRM_PRODUCTION_RESTORE=prosbase scripts/restore.sh production <object name or local file>
```

Mongo is not restored by this script; restore it by hand with `mongorestore --archive --gzip` from a decrypted archive if `BACKUP_MONGO=1` was used. To restore the server configuration, download a `prosbase-config-*.tar.gz.enc` object and unpack it into an empty directory (paths inside are relative to `/`), then copy back what you need:

```bash
mkdir -p /root/config-restore && cd /root/config-restore
openssl enc -d -aes-256-cbc -pbkdf2 -pass env:BACKUP_ENCRYPTION_KEY -in prosbase-config-<stamp>.tar.gz.enc | tar -xzf -
```

### Server prerequisites

The compose files assume the following exists outside this repository. Recreate it when the droplet is rebuilt.

- **GitHub secrets** (environment `production`, which only `main` can deploy to; never repository-level, where any branch's workflow could read them): `DO_HOST`, `DO_SSH_KEY` (an ed25519 key installed with `restrict` in the `deploy` user's `authorized_keys`) and `DO_HOST_FINGERPRINT`, the SHA256 fingerprint of the droplet's **ECDSA** host key (`ssh-keygen -l -E sha256 -f /etc/ssh/ssh_host_ecdsa_key.pub`), which is the key the action's Go SSH client negotiates; the ED25519 fingerprint fails with "host key fingerprint mismatch". **Repository variables**: `DEPLOY_SSH_USER` = `deploy` (unset means `root`) and `VITE_GA_MEASUREMENT_ID`. The GHCR packages `migrate`, `api`, `worker` and `web` are created by the first deploy and linked to this repository, which lets the jobs' own `GITHUB_TOKEN` push and pull them; a package recreated by hand needs this repository given Actions access in its settings. The `deploy` user has `docker` group membership and ownership of `/opt/prosbase`, `/var/lock/prosbase-droplet.lock` and `/var/backups/prosbase`, and reads the repository with a copy of root's GitHub deploy key; root has the checkout in `safe.directory` because the nightly backup cron still runs as root.
- **Checkout**: `/opt/prosbase` with `.env` (from `.env.example`). The deploy's `git clean` keeps it.
- **Database roles**: the API and workers connect as `prosbase_app` (`POSTGRES_APP_PASSWORD` in `.env`), which can read and write rows but not create, alter, drop or truncate tables; only `migrate` connects as the owner. To recreate it, as the owner: `CREATE ROLE prosbase_app LOGIN PASSWORD '...'`, then `GRANT CONNECT ON DATABASE prosbase`, `GRANT USAGE ON SCHEMA public`, `GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public`, `GRANT USAGE, SELECT, UPDATE ON ALL SEQUENCES IN SCHEMA public`, and the same two grants as `ALTER DEFAULT PRIVILEGES FOR ROLE prosbase IN SCHEMA public` so new tables are covered.
- **Origin firewall**: `web` publishes no host port, so the API's rate limits can trust `CF-Connecting-IP`. `/usr/local/bin/prosbase-firewall.sh` and `prosbase-firewall.service` (rules in the `DOCKER-USER` chain limiting port 80 to Cloudflare's ranges, since Docker-published ports bypass `ufw`) are still installed but have nothing to filter; they matter again only if the emergency rollback below publishes port 80. Reinstall them if the droplet is rebuilt.

### Cloudflare tunnel

`prosbase.com`, `www` and `beta` are proxied CNAMEs to the `prosbase-production` tunnel, served by the `cloudflared` service (compose profile `tunnel`, started once with `docker compose --profile tunnel up -d --no-deps cloudflared`, never by a deploy) with `TUNNEL_TOKEN` from `.env`; it forwards to `http://web:80` on the compose network. The tunnel was created from the CLI on the droplet with the origin certificate in `/root/.cloudflared-preview` (`docker run --rm -v /root/.cloudflared-preview:/home/nonroot/.cloudflared cloudflare/cloudflared:<version> tunnel ...`), so its credentials never left the server. The directory name is historical (it was first made for a preview tunnel that is gone); never delete it with preview leftovers, it is in the config backup. Check the tunnel with `docker compose logs --tail 20 cloudflared` ("Registered tunnel connection"). Minimum TLS is 1.2, and `beta.` and `www.` redirects are done in `apps/web/server`, not at the edge.

The SSL/TLS mode is still `flexible` on purpose, because it keeps the emergency rollback working. **Emergency rollback (tunnel down):** put `'80:80'` back on `web` and redeploy, then recreate the `prosbase.com`, `www` and `beta` records as proxied A records to the droplet's IP; remove both again once the tunnel is healthy. Switching the mode to `Full` would end that fallback, so it waits until the fallback is no longer wanted.

### Diagnostics

- `LOG_LEVEL=debug` in `/opt/prosbase/.env` adds a line per BullMQ job and per skipped loop tick. Restart the service to apply it.
- `docker compose kill -s SIGUSR2 <service>` asks a worker for a heap snapshot (`apps/worker`, heap-snapshot module). Two snapshots taken some time apart, compared in Chrome DevTools, show what is piling up; writing one pauses the process for a few seconds.
- Worker healthchecks read a heartbeat file the process writes every 30 seconds while Redis answers and its consumers run; the container turns unhealthy once the file is older than 90 seconds. Docker does not restart an unhealthy container by itself: the status gates the deploy's `--wait` and shows in `docker ps`.
- Each service sets `PGAPPNAME` to its compose service name (`migrate`, `api`, `worker`, `match-worker`, `esports-worker`), which postgres.js and drizzle-kit send as `application_name`. To see who holds connections:

```bash
docker compose exec postgres psql -U prosbase -c "SELECT application_name, state, count(*) FROM pg_stat_activity WHERE datname = 'prosbase' GROUP BY 1, 2 ORDER BY 3 DESC"
```

### Releasing the desktop app

Only the desktop app is versioned. A release takes a pull request and a tag:

1. On a branch from an up-to-date `main`, run `bun run release:desktop`. release-it picks the next version from the conventional commits; its `before:bump` hook (`apps/desktop/scripts/bump-version.ts`) writes it to `apps/desktop/src-tauri/tauri.conf.json`, `Cargo.toml` and `Cargo.lock`, release-it writes `apps/desktop/package.json`, and the `after:bump` hook refreshes the root `bun.lock`. It then updates `apps/desktop/CHANGELOG.md` and commits `chore: release desktop vX.Y.Z`.
2. Open a pull request with that commit and squash-merge it once CI passes.
3. Tag the merge commit on `main` and push the tag: `git tag desktop-vX.Y.Z <sha> && git push origin desktop-vX.Y.Z`.
4. `.github/workflows/desktop-release.yml` runs the checks, verifies that the tag is on `main` and matches `tauri.conf.json`, builds the NSIS and MSI installers on Windows, signs them for the updater, uploads them privately to the `prosbase-desktop-updates` bucket and creates a **draft** GitHub release.
5. Install the draft's installer once on a Windows machine and check login, a scan and the overlay.
6. Publish the draft. `.github/workflows/desktop-publish.yml` makes that version's files public and points `desktop/latest.json` at it, so installed apps offer the update.

If the build is bad, do not publish the draft: delete it and the tag, fix, and release a new version. A version number is never reused, because the workflow refuses to overwrite a version already in the bucket.

**Updater signing key.** The updater refuses an update whose signature does not match the public key compiled into the installed app (`plugins.updater.pubkey` in `tauri.conf.json`). The private key and its password are the repository secrets `TAURI_SIGNING_PRIVATE_KEY` and `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`; keep an offline copy in the password manager. If the private key is lost, installed apps can never update again and every user has to install a build with a new public key by hand. Never rotate the key without first shipping the new public key in a release signed with the old one. `DESKTOP_SPACES_KEY` and `DESKTOP_SPACES_SECRET` upload the artifacts to the bucket. This signature is not Windows code signing: the installers have no Authenticode signature, so SmartScreen warns on first install.

## Desktop app

The PROSBASE Stream Manager finds live games of pros, runs a Twitch chat poll to pick one, opens it in the League spectator and drives the OBS overlay. Setup, development hazards (dev mode talks to production) and the release are in [apps/desktop/README.md](apps/desktop/README.md).

## Troubleshooting

| Symptom                                                                                        | Fix                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| ---------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `dev:db` fails with "port is already allocated" or "address already in use"                    | Something else holds 55432, 56379 or 57017 (often another checkout's datastores: see [Running two checkouts](#running-two-checkouts)). Set `POSTGRES_PORT`, `REDIS_PORT` or `MONGO_PORT` in `.env` and change the port in `DATABASE_URL`, `REDIS_URL` or `MONGODB_URL` to match.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| `db:setup` fails with `role "prosbase" does not exist`, or Redis reports an unexpected version | The URLs in `.env` reach a different server than the Docker one, typically a Homebrew Postgres or Redis on 5432 or 6379 left over from an older `.env`. Depending on the Docker engine (OrbStack, split IPv4/IPv6 binds) `dev:db` still reports healthy in that case. Use the ports from `.env.example` (55432, 56379, 57017) in both the `*_PORT` values and the URLs.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| Local data is gone after updating                                                              | The dev datastores moved to the fixed project `prosbase-dev`. Older checkouts used volumes named after their folder, still there: find them with `docker volume ls` (for a folder called `prosbase-v2`, `prosbase-v2_postgres_data`, `prosbase-v2_mongo_data`, `prosbase-v2_redis_data`). Either re-import (`bun run db:setup` and let the worker sync) or copy them: stop the old containers (`docker compose -p prosbase-v2 -f docker-compose.dev.yml down`, without `-v`) and the new ones (`bun run dev:db:down`), remove only the new, empty volume (`docker volume rm prosbase-dev_postgres_data`), then `docker run --rm -v prosbase-v2_postgres_data:/from:ro -v prosbase-dev_postgres_data:/to alpine cp -a /from/. /to/`. Repeat for `mongo_data` and `redis_data`, then `bun run dev:db`. Compose warns that the volumes were "not created by Docker Compose"; that is harmless. |
| `bun run dev` (web) or `dev:desktop` stops with "Port 3000 is already in use" (or 3003)        | Another process holds the port; the dev servers bind 127.0.0.1 with a fixed port on purpose rather than moving or answering on IPv6 only. Find it with `lsof -nP -iTCP:3000 -sTCP:LISTEN` and stop it; often a container from another project or a second checkout running `bun run dev`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| `localhost:3000` shows another app, or `[::1]:3000` and `127.0.0.1:3000` show different pages  | Something holds the other address family on the same port, for example an older Vite that bound `[::1]:3000` only; the web dev server binds `127.0.0.1` and cannot see it. Find it with `lsof -nP -iTCP:3000 -sTCP:LISTEN` and stop it.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| API exits with `Invalid API environment`                                                       | A required variable is missing or empty; the message names it. See [Environment variables](#environment-variables).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| Worker exits with `Invalid worker environment`                                                 | Same for the worker; the main and match workers need `RIOT_API_KEY`, even a placeholder.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| `db:push` fails on `gin_trgm_ops` or `pg_trgm`                                                 | The extension is missing. Run `bun run db:setup`, which installs it before pushing.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| Worker logs 401 or 403 from Riot                                                               | The development key expired (24 hours) or is still the placeholder. Put a fresh key in `.env` and restart the worker.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| `bun install` rewrites `bun.lock`, or odd runtime errors                                       | Your Bun is not 1.4.4. Use `bunx bun@1.4.4 install` and `bunx bun@1.4.4 run <script>`. CI fails a pull request whose `bun.lock` is out of date, so on 1.4.4 a clean checkout of `main` installs without changes.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| Type-check or lint result looks stale                                                          | Turbo replayed a cached result. Add `--force`, for example `bunx turbo type-check --force`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| Desktop app cannot open the spectator                                                          | Vanguard must be fully closed (tray icon, Exit) before launching the app.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| Windows SmartScreen warns on the desktop installer                                             | Expected: the installers carry no Authenticode signature. Choose "More info", then "Run anyway".                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |

## License

MIT. See [LICENSE](LICENSE).
