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

**Esports, no key needed.** The esports worker reads the public lolesports.com feeds and needs only Redis, plus Postgres to record finished series: `cd apps/worker && bun run src/esports.ts`. Within about two minutes (measured, it will vary) `/esports` shows the schedule and any live games. Set `ESPORTS_RECORD=false` to poll without writing to Postgres.

**Riot data needs a development key.** Sign in at [developer.riotgames.com](https://developer.riotgames.com) and copy the development API key into `RIOT_API_KEY` in `.env`. A development key expires after 24 hours and has low rate limits, so expect slow progress and renew it daily. With the `RGAPI-xxx` placeholder the main worker starts, but every Riot call fails with 401 or 403.

**Players and teams come from Leaguepedia.** The main worker's Leaguepedia sync starts 5 seconds after `bun run dev` and runs leagues, teams, team-league links and players in that order (then once a day). Measured on an empty database (it will vary): leagues within half a minute, teams after 5 to 10 minutes (it logs its progress about once a minute), then team-league links and players about a minute or two apart; Leaguepedia's own rate limits and outages can stretch this. It needs no Riot key, so it runs even with the placeholder. Restarting the worker starts the sequence again from leagues. If teams fail, team-league links and players are skipped for that run rather than written against a half-filled teams table, and a step that has not succeeded for two days logs a warning on each run.

**Link Riot accounts to players.** Log in at `/dashboard/login` with `ADMIN_PASSWORD` from `.env`. Under **Summoners** (`/dashboard/assign`), add an account by Riot ID and assign it to a player; players missing from Leaguepedia can be created under **Players**. Adding an account looks it up at Riot, so the API needs `RIOT_API_KEY` too. The main worker then picks the accounts up: summoner refresh updates ranks, match collection queues their recent ranked games every 5 minutes, and the leaderboard job fetches the Challenger, Grandmaster and Master ladders.

**Probuilds** need the match worker as well, which turns queued match ids into probuild rows: `cd apps/worker && bun run src/match.ts`.

### Environment variables

Every variable is listed, with comments, in [`.env.example`](.env.example); the defaults match `docker-compose.dev.yml`. The API and each worker validate their environment with zod at startup and exit with `Invalid API environment` or `Invalid worker environment` and the missing keys. An empty value counts as unset.

| Process        | Required                                                      | Reads in addition (optional, empty = feature off)                                                                                                                                                      |
| -------------- | ------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| API            | `ADMIN_PASSWORD`, `JWT_SECRET`, `DATABASE_URL`, `MONGODB_URL` | `REDIS_URL`, `CACHE_REDIS_URL`, `PORT`, `CORS_ORIGIN`, `SITE_URL`, `LOG_LEVEL`, `OVERLAY_KEY`, `ADMIN_TOTP_SECRET`, `RIOT_API_KEY`, `LOLESPORTS_API_KEY`, `PROFILE_DISCORD_WEBHOOK_URL`, `DO_SPACES_*` |
| Main worker    | `DATABASE_URL`, `RIOT_API_KEY`                                | `REDIS_URL`, `CACHE_REDIS_URL`, `LOG_LEVEL`, `TWITCH_CLIENT_ID`, `TWITCH_OAUTH_TOKEN`                                                                                                                  |
| Match worker   | `DATABASE_URL`, `MONGODB_URL`, `RIOT_API_KEY`                 | `REDIS_URL`, `LOG_LEVEL`                                                                                                                                                                               |
| Esports worker | `DATABASE_URL`, unless `ESPORTS_RECORD=false`                 | `REDIS_URL`, `SITE_URL`, `LOG_LEVEL`, `LOLESPORTS_API_KEY`, `ESPORTS_DISCORD_WEBHOOK_URL`                                                                                                              |
| Web (build)    | none                                                          | `VITE_API_URL` (default `http://localhost:3001/api`), `VITE_GA_MEASUREMENT_ID`; `generate:robots` reads `SITE_URL`; `apps/web/src/lib/web-env.server.ts` validates `API_ORIGIN`, `SITE_URL`, `PORT`    |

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
    web[Web app + server<br/>apps/web]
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

| Process          | Entry point                  | Production (Kamal service / role) | Talks to                                                                   |
| ---------------- | ---------------------------- | --------------------------------- | -------------------------------------------------------------------------- |
| API              | `apps/api/src/index.ts`      | `prosbase-api`                    | Postgres, Mongo, Redis, cache-redis, Riot API, lolesports, Spaces, Discord |
| Main worker      | `apps/worker/src/index.ts`   | `prosbase-worker` / `worker`      | Postgres, Redis, cache-redis, Riot API, Leaguepedia, Twitch                |
| Match worker     | `apps/worker/src/match.ts`   | `prosbase-worker` / `match`       | Postgres, Mongo, Redis (queue), Riot API                                   |
| Esports worker   | `apps/worker/src/esports.ts` | `prosbase-worker` / `esports`     | Redis, Postgres (recording), lolesports, Discord                           |
| Web server       | `apps/web/server/index.ts`   | `prosbase-web`                    | API (proxies `/api`, `/sitemap.xml` and `/sitemaps/*.xml`)                 |
| Schema migration | `packages/db/Dockerfile`     | run once per deploy               | Postgres, as the owner role; exits when done                               |

- **Workers**: one image run as three processes; what each does, the BullMQ jobs with their schedules and the interval loops are in [apps/worker](apps/worker/README.md).
- **API** (Hono): serves `/api/*` from Postgres, Mongo and the worker-written Redis keys, caches public responses in `cache-redis`, and runs the admin endpoints behind a JWT.
- **Web**: a React app in React Router framework mode (Vite), rendered on the server. In production `apps/web/server` serves the build and the rendered pages, proxies `/api` (and the sitemaps the API builds) to the API and does the host redirects. The OBS overlay is the `/stream-overlay` route.
- **Desktop** (Tauri): always talks to the production API (`/api/live/*`, `/api/overlay/state`, `/api/admin/login`).
- **Production topology**: Cloudflare, then a tunnel (`cloudflared`), then `kamal-proxy`, then `web`, which proxies `/api` back through `kamal-proxy` (host `kamal-proxy`) to `api`. No public host port. The datastores run from `docker-compose.yml` and deploys never touch them.

### Caching and rate limiting

Response caching (Cloudflare edge, cache-redis, worker-written Redis data) and the inbound rate limits are described in [apps/api](apps/api/README.md#caching); the limits on outbound calls to Riot, Leaguepedia, lolesports and Twitch in [apps/worker](apps/worker/README.md#outbound-limits).

### Logging and errors

Logging is pino, JSON on stdout, written synchronously so Docker's json-file driver keeps every line even when a process exits right after logging. Each line carries `service` and `module`, ISO time, and errors under `err` with their cause chain; URLs in fetch errors are redacted, since a Discord webhook URL is a secret. `LOG_LEVEL` (default `info`) is validated by both env schemas; `debug` adds a line per BullMQ job and per skipped loop tick. The API writes one `request` line per request, except `/api/health`. Outages (Redis connections, cache store, rate-limit store) are logged once when they start and once when they end, not once per request.

- **Fail fast at startup.** Each process parses its environment with zod (`apps/api/src/env.ts`, `apps/worker/src/runtime/env.ts`, `apps/web/src/lib/web-env.server.ts`) and exits naming the missing or malformed keys. A malformed `ADMIN_TOTP_SECRET` also stops the API, so the deploy's health check rolls the release back.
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
| `bun run release:desktop` | Bump the desktop version and changelog (see [Releases and signing](apps/desktop/README.md#releases-and-signing))    |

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
- **Database schema.** The schema lives in `packages/db/src/schema` and is applied with `drizzle-kit push` on every deploy. Because rollback must keep working against the newer schema, a release may only add: new tables, new nullable columns (or with a default), new indexes. Drops and renames ship one release after the code stopped using the old shape. Postgres extensions go in `packages/db/scripts/ensure-extensions.ts`, since push cannot install them. A new unique index over existing duplicates fails the deploy: clean the data first with a one-off script run by hand. See [packages/db](packages/db/README.md).
- **API contract.** The API and the web deploy one after the other, open tabs keep running the previous bundle, and a rollback puts an older API in front of a newer client. Rename request fields additively (accept the old and the new name for one release, then drop the old one); a schema that silently drops an unknown field turns a stale name into "field left out". Where a field can only be renamed outright, make the schema strict (`z.strictObject`) so the stale name is a 400, as the admin manual-player body did (`summonerIds` became `puuids`). Change response shapes additively too: send the new field next to the old one for a release. An endpoint used only by the dashboard may change outright (as the admin lists did, `pagination` became `meta`) when the pull request says that every open `/dashboard` tab must be reloaded after the deploy and after a rollback.
- **Code.** Follow the conventions already in the workspace you change. Tests sit next to the code as `*.test.ts`, and a behaviour change comes with a test that fails without it. Comments explain why, never what. Group code by feature and keep it next to its only user; move it to a shared package when a second user appears. New environment variables go into the zod schema of the process that reads them and into `.env.example` with a comment; production ones also into `docker-compose.yml`.

### Versioning

Only the desktop app has version numbers: semver in `apps/desktop/src-tauri/tauri.conf.json`, with `apps/desktop/CHANGELOG.md` generated from conventional commits. The web app, API and workers deploy continuously from `main`; their version is the commit SHA.

## Deployment

A push to `main` deploys that exact commit to the droplet with [Kamal](https://kamal-deploy.org) (`.github/workflows/deploy.yml`, configs in `config/`). A push that changes only Markdown or desktop files does not deploy. Commands in this section run on the production server unless they say otherwise; read a whole step before running it, since several stop the site or replace data.

- **Schema.** There are no migration files. The `migrate` image runs `packages/db/scripts/ensure-extensions.ts` and then `drizzle-kit push` on every deploy, diffing `packages/db/src/schema` against the live database. `ensure-extensions.ts` also sets `summoners_match_info` to analyze after 0.5% of its rows change (skipped on an empty database, applied on the next deploy). So SQL written anywhere else is never applied, a renamed column is a drop plus an add unless done in two deploys, and a unique index over existing duplicates fails the deploy.
- **Postgres client.** The apps use postgres.js 4 through Drizzle, which overrides the parsers for `timestamp`, `timestamptz` and `date` and the `jsonb` serializer; `packages/db/src/connection.test.ts` fails if an upgrade stops honouring that. postgres.js 4 lets the server type every parameter, so in raw SQL (`` sql`...` ``, `db.execute`) pass a timestamp as an ISO string (`date.toISOString()`), never a `Date`.
- **Images.** `docker-bake.hcl` builds the four images (`migrate`, `api`, `worker`, `web`). Every pull request builds them, runs them as the Kamal configs do (`scripts/deploy/smoke.sh`: datastores from `docker-compose.yml`, `migrate`, then all five processes until healthy), pushes them to `ghcr.io/jubstaaa/prosbase-v2/<image>` under the git tree hash and attests their provenance. On `main` the deploy reuses the images of the pull request with the same tree and tags them with the commit SHA; it builds them again only when none exist. The web image takes the repository variable `VITE_GA_MEASUREMENT_ID`, and the build fails when it is empty.
- **What a deploy does.** It checks that all four images are attested from the commit's tree, then over SSH as `deploy` runs `scripts/deploy/prepare.sh`: a lock, a checkout of the commit in `/opt/prosbase`, the datastore guard below, a 4 GB free-space check, a pre-migration dump when `packages/db/src/schema` changed since the live release (the last two dumps are kept in `/var/backups/prosbase`), a read-only plan of the schema changes in the log, then `migrate` by its verified digest. Then Kamal deploys `config/deploy.api.yml`, `config/deploy.worker.yml` and `config/deploy.web.yml` in that order: each new container boots beside the old one, the old one stops only when the new one is healthy (the proxy health check for `api` and `web`, the image `HEALTHCHECK` heartbeat for the workers), and a failed boot leaves the old one running. The run ends with a request to `https://prosbase.com`. A failure opens a `deploy-failure` issue naming the release before it; since each service switches on its own, production can then run a mix of the two releases until you roll back or fix forward.
- **Secrets.** Kamal passes no secrets. `/opt/prosbase/.env` stays the single source; `scripts/deploy/write-env.sh` writes `.env.api`, `.env.worker` and `.env.migrate` next to it (mode 0400, owned by `deploy`, uid 1000 like the images' `bun` user), each with only what that process needs and the datastore URLs built in. The API and worker containers mount theirs at `/run/secrets/app.env` and read it with `bun --env-file`; `web` gets no secrets. After editing `.env`, as `deploy`: `scripts/deploy/write-env.sh`, then `docker restart $(docker ps -q --filter label=service=prosbase-api --filter label=service=prosbase-worker)`.
- **Datastore guard.** Postgres, Mongo, Redis and cache-redis are not recreated, started or changed by a deploy. If a running datastore container differs from `docker-compose.yml`, the deploy stops and nothing changes. Recreating a datastore is a deliberate step: see [Recreating a datastore](scripts/README.md#recreating-a-datastore).

### Rollback

Run the `Deploy` workflow by hand with `image_tag` set to the full SHA of an earlier commit on `main` whose images were attested (the `deploy-failure` issue names the release before a failed one). It redeploys the three Kamal configs with those images and skips `prepare.sh`, so no schema changes: that is why the additive-only schema rule matters. Reverting a change that added columns leaves them in place, harmlessly; reverting a drop or rename is a manual database job. Then revert the bad commit on `main`, otherwise the next push deploys it again. Releases from before the move to Kamal have no attested images and cannot be targets.

### Operations

What the droplet needs outside this repository, the Cloudflare tunnel, recreating a datastore, building a release on the droplet, and backups and restore are in [scripts/README.md](scripts/README.md). Worker diagnostics are in [apps/worker](apps/worker/README.md#diagnostics), open database connections in [packages/db](packages/db/README.md#connections).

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
