# Prosbase

Prosbase tracks League of Legends pro players. [prosbase.com](https://prosbase.com) shows solo-queue leaderboards of pros, their accounts and ranks, probuilds (the items and skill orders pros play), live games, pentakills, Twitch streams, and esports schedules, live games and standings. Background workers collect the data from the Riot API, the lolesports.com feeds, Leaguepedia and Twitch. Admins manage players and accounts in `/dashboard`. A Windows desktop app, the PROSBASE Stream Manager, lets a streamer spectate pro games chosen by Twitch chat, with an OBS overlay served by the web app. Everything runs in production on one Docker host behind Cloudflare.

- [Architecture](#architecture)
- [Repository map](#repository-map)
- [Prerequisites](#prerequisites)
- [Quick start](#quick-start)
- [Getting data locally](#getting-data-locally)
- [Environment variables](#environment-variables)
- [Everyday commands](#everyday-commands)
- [Testing](#testing)
- [Contributing](#contributing)
- [Preview environment](#preview-environment)
- [Deployment and operations](#deployment-and-operations)
- [Desktop app](#desktop-app)
- [Versioning](#versioning)
- [Troubleshooting](#troubleshooting)
- [License](#license)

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

- **Main worker** (`apps/worker/src/index.ts`): BullMQ jobs on schedules (leaderboard, summoner refresh, match collection, ghost discovery, season archive, stream status) plus two interval loops that sync esports entities and game stats from Leaguepedia. Riot calls go through `packages/riot-api`.
- **Match worker** (`match.ts`): consumes the `match-process` queue the match collection fills, fetches each match and its timeline, and writes participants to Postgres and the timeline events to Mongo. Its own process, so a heavy job in the main worker cannot stall it.
- **Esports worker** (`esports.ts`): polls lolesports.com for the schedule, live games and frames, and publishes them to Redis for the API. It also records finished series into Postgres, retrains the win-probability model and posts "match is live" to Discord.
- **API** (`apps/api`, Hono): serves `/api/*` from Postgres, Mongo and the worker-written Redis keys, caches public responses in `cache-redis`, and runs the admin endpoints behind a JWT.
- **Web** (`apps/web`): a React SPA (Vite). In production `apps/web/server` serves the build, proxies `/api` to the API and does the host redirects. The OBS overlay is the `/stream-overlay` route.
- **Desktop** (`apps/desktop`, Tauri): always talks to the production API (`/api/live/*`, `/api/overlay/state`, `/api/admin/login`).
- **Production topology**: Cloudflare → tunnel (`cloudflared`) → `web` → `api`. No public host port. Deploys never touch the datastores. Details in [docs/operations.md](docs/operations.md).

[docs/architecture.md](docs/architecture.md) goes deeper: queues and schedules, caching layers, rate limiting, logging and error handling.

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
├── docs/             # architecture.md, operations.md
├── scripts/          # Backup and restore, k6 load test, git hook installer, root bun test guard
├── docker-compose.dev.yml        # Local Postgres, Mongo, Redis
├── docker-compose.yml            # Production stack
└── docker-compose.preview.yml    # Review environment for a preview/* branch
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

## Prerequisites

- **Bun 1.4.4** exactly, the version in `package.json` `packageManager`. The Docker images and CI use the same one, and the pin is deliberate (see [CONTRIBUTING.md](CONTRIBUTING.md#bun-version)). If your global Bun is different, prefix commands with `bunx bun@1.4.4`, for example `bunx bun@1.4.4 install`.
- **Docker** with Compose v2, for the local datastores.
- **Git**.
- Free local ports 3000 (web), 3001 (API), 55432 (Postgres), 56379 (Redis), 57017 (Mongo). The datastores deliberately avoid the standard ports, so a Homebrew Postgres or Redis can keep running; all of them can be moved (see [Troubleshooting](#troubleshooting)).
- **Desktop app only**: Rust stable (`rustup`) and Windows 10+ to build installers; macOS works for development. The Tauri CLI comes with `bun install` (`@tauri-apps/cli` in `apps/desktop`), so nothing else is installed with cargo.

## Quick start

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

## Getting data locally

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

## Environment variables

Every variable is listed, with comments, in [`.env.example`](.env.example); the defaults match `docker-compose.dev.yml`. The API and each worker validate their environment with zod at startup and exit with `Invalid API environment` or `Invalid worker environment` and the missing keys. An empty value counts as unset.

| Process        | Required                                                      | Reads in addition (optional, empty = feature off)                                                                                                                                                       |
| -------------- | ------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| API            | `ADMIN_PASSWORD`, `JWT_SECRET`, `DATABASE_URL`, `MONGODB_URL` | `REDIS_URL`, `CACHE_REDIS_URL`, `PORT`, `CORS_ORIGIN`, `SITE_URL`, `LOG_LEVEL`, `OVERLAY_KEY`, `ADMIN_TOTP_SECRET`, `RIOT_API_KEY`, `LOLESPORTS_API_KEY`, `PROFILE_DISCORD_WEBHOOK_URL`, `DO_SPACES_*`  |
| Main worker    | `DATABASE_URL`, `RIOT_API_KEY`                                | `REDIS_URL`, `CACHE_REDIS_URL`, `LOG_LEVEL`, `TWITCH_CLIENT_ID`, `TWITCH_OAUTH_TOKEN`                                                                                                                   |
| Match worker   | `DATABASE_URL`, `MONGODB_URL`, `RIOT_API_KEY`                 | `REDIS_URL`, `LOG_LEVEL`                                                                                                                                                                                |
| Esports worker | `DATABASE_URL`, unless `ESPORTS_RECORD=false`                 | `REDIS_URL`, `SITE_URL`, `LOG_LEVEL`, `LOLESPORTS_API_KEY`, `ESPORTS_DISCORD_WEBHOOK_URL`                                                                                                               |
| Web (build)    | none                                                          | `VITE_API_URL` (default `http://localhost:3001/api`), `VITE_GA_MEASUREMENT_ID`; `generate:seo` reads `DATABASE_URL` and `SITE_URL`; `apps/web/server/env.ts` validates `API_ORIGIN`, `SITE_URL`, `PORT` |

`REDIS_URL` defaults to `redis://localhost:56379` (the dev Redis). `RIOT_API_KEY` is optional for the API process, but its live-game lookups and admin account lookups fail without it. Production-only values (`POSTGRES_*`, `MONGO_PASSWORD`, `TUNNEL_TOKEN`, `BACKUP_*`) are described in `.env.example` and [docs/operations.md](docs/operations.md). The preview stack has its own list in [`.env.preview.example`](.env.preview.example).

## Everyday commands

Run from the repository root.

| Command                   | Does                                                                                                                 |
| ------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| `bun run dev`             | API, web and main worker in watch mode (Turbo)                                                                       |
| `bun run dev:db`          | Start local Postgres (55432), Mongo (57017) and Redis (56379) and wait until they are healthy                        |
| `bun run dev:db:down`     | Stop the local datastores (data stays in Docker volumes)                                                             |
| `bun run dev:all`         | `dev:db` then `dev`                                                                                                  |
| `bun run db:setup`        | Install extensions, push the schema, apply the table settings; safe to re-run                                        |
| `bun run db:push`         | Push schema changes from `packages/db/src/schema` to the local database                                              |
| `bun run db:studio`       | Drizzle Studio on the local database                                                                                 |
| `bun run test`            | Every workspace's tests (Turbo)                                                                                      |
| `bun run type-check`      | Type-check every workspace                                                                                           |
| `bun run lint`            | ESLint every workspace and the root scripts                                                                          |
| `bun run format`          | Prettier, writing (`format:check` only reports, as CI does)                                                          |
| `bun run check`           | What CI runs: format check, lint, type-check, tests, builds, knip, `dupes`, `deps:graph`. Run it before opening a PR |
| `bun run dev:desktop`     | Desktop app in dev mode (Tauri CLI from npm); see the warning in the desktop README                                  |
| `bun run release:desktop` | Bump the desktop version and changelog (see [CONTRIBUTING.md](CONTRIBUTING.md#releasing-the-desktop-app))            |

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

## Testing

`bun run test` runs `bun test` in every workspace through Turbo. Tests need no `.env` and no running datastores: the API's test preload (`apps/api/src/test/setup.ts`) overwrites every service URL with a closed port, so a test that forgets a stub fails fast instead of reaching a real service. Tests live next to the code they cover as `*.test.ts`. Desktop hook tests that render React run on happy-dom.

CI (`.github/workflows/check.yml`) also runs `bun audit`, Trivy (`trivy.yaml`; `bun run security:fs` locally) and checks that the Dockerfiles use the pinned Bun; pull requests that touch the Rust crate (`apps/desktop/src-tauri/`) add `cargo fmt --check`, `cargo clippy -D warnings`, `cargo test` and `cargo audit` on Windows. The web, desktop and API bundles are built on Linux in every run.

## Contributing

Work on a branch, open a pull request, and squash-merge once CI passes. A merge to `main` deploys to production automatically. Commit messages follow Conventional Commits (the desktop changelog is generated from them), new dependency versions must be at least 14 days old, and schema changes are additive only. The rules specific to this repository are in [docs/engineering.md](docs/engineering.md); the general process is in the [account-wide CONTRIBUTING](https://github.com/Jubstaaa/.github/blob/main/CONTRIBUTING.md).

## Preview environment

To try a branch against real data before merging, push it as `preview/<anything>`:

```bash
git push origin HEAD:preview/my-change
```

`.github/workflows/preview.yml` runs the checks and deploys it to `https://preview.prosbase.com`. There is one slot: the latest push to any `preview/*` branch owns it. The preview runs the API, the web app and the esports worker (with recording off) against production Postgres and Mongo through read-only roles, with its own Redis. So:

- every write fails (admin edits, profile requests, uploads);
- no schema push runs, so a branch that changes the schema cannot be previewed until that schema is live;
- the main and match workers do not run there.

Delete the branch, or run the workflow manually with `action: teardown`, to free the slot.

## Deployment and operations

- A push to `main` runs the checks, then `.github/workflows/deploy.yml` builds and deploys that commit to the production host and rolls back automatically if health checks fail. Markdown-only and desktop-only pushes do not deploy.
- `drizzle-kit push` applies the schema on every deploy; there are no migration files.
- The `Rollback Production` workflow switches back to one of the last five releases.
- Datastores are never recreated by a deploy.

Deploy internals, rollback, datastore maintenance, backups and restore, server prerequisites, the Cloudflare tunnel and emergency procedures: [docs/operations.md](docs/operations.md).

## Desktop app

The PROSBASE Stream Manager finds live games of pros, runs a Twitch chat poll to pick one, opens it in the League spectator and drives the OBS overlay. Setup, development hazards (dev mode talks to production) and the release are in [apps/desktop/README.md](apps/desktop/README.md).

## Versioning

Only the desktop app has version numbers: semver in `apps/desktop/src-tauri/tauri.conf.json`, with `apps/desktop/CHANGELOG.md` generated from conventional commits. The web app, API and workers deploy continuously from `main`; their version is the commit SHA.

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
| A `preview/*` push deploys but writes fail or new columns are missing                          | Expected: the preview is read-only and pushes no schema. See [Preview environment](#preview-environment).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |

## License

Proprietary. All rights reserved. See [LICENSE](LICENSE).
