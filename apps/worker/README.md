# @prosbase/worker

Background jobs that fill the databases. One codebase and one Docker image, run as three processes with different entry points in `src/`.

| Entry point  | Production service | Does                                                                                                                                                                |
| ------------ | ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `index.ts`   | `worker`           | BullMQ jobs: leaderboard update, summoner refresh, match collection, ghost discovery, season archive, Twitch stream status; Leaguepedia entity and stats sync loops |
| `match.ts`   | `match-worker`     | Consumes the `match-process` queue: fetches matches and timelines from Riot and writes probuild rows (Postgres) and timeline events (Mongo)                         |
| `esports.ts` | `esports-worker`   | Polls lolesports.com for schedule, live games and frames, publishes them to Redis; records finished series, retrains the win model, posts to Discord                |

The processes are separate so that a memory-heavy job in the main worker cannot stall match processing into BullMQ lock expiry, and so that the unofficial lolesports polling stays apart from the Riot API work.

Inside `src/`, code is grouped by what it serves: process runtime (env, Redis clients, logger, heartbeat, shutdown, guarded loop), the lolesports live polling, the Leaguepedia client and sync, and the BullMQ job processors. Each job processor takes its dependencies as an argument, which is how the tests stub Riot, Postgres and Redis.

## Running

```bash
bun run dev                 # main worker in watch mode (also started by the root `bun run dev`)
bun run src/match.ts        # match worker
bun run src/esports.ts      # esports worker
bun run test                # bun test, no datastores needed
bun run type-check
bun run lint
```

`src/scripts/run-esports-sync.ts` runs the Leaguepedia entity sync by hand with `bun run <path>`; it writes to whatever `DATABASE_URL` points at. One-off backfills are removed once they have run; the git history has them.

## Environment

| Process        | Required                                      | Optional                                                                                                               |
| -------------- | --------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| Main worker    | `DATABASE_URL`, `RIOT_API_KEY`                | `REDIS_URL`, `CACHE_REDIS_URL` (cache invalidation), `TWITCH_CLIENT_ID`, `TWITCH_OAUTH_TOKEN`, `SITE_URL`, `LOG_LEVEL` |
| Match worker   | `DATABASE_URL`, `MONGODB_URL`, `RIOT_API_KEY` | `REDIS_URL`, `LOG_LEVEL`                                                                                               |
| Esports worker | `DATABASE_URL` unless `ESPORTS_RECORD=false`  | `REDIS_URL`, `ESPORTS_RECORD`, `ESPORTS_DISCORD_WEBHOOK_URL`, `LOLESPORTS_API_KEY`, `SITE_URL`, `LOG_LEVEL`            |

`REDIS_URL` defaults to `redis://redis:6379` (the dev Redis in `docker-compose.dev.yml`). Without the Twitch keys the stream-status job logs a warning and skips. `LOG_LEVEL=debug` adds a line per job and per skipped loop tick. In production, `docker kill -s SIGUSR2 <container>` (list them with `docker ps --filter label=service=prosbase-worker`) writes a heap snapshot ([Diagnostics](#diagnostics)).

## Jobs and loops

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

## Outbound limits

Riot API (`packages/riot-api`): twisted retries once on 429 and every call is raced against a 15 s timeout; jobs fan out in fixed-size groups (`chunk` plus `Promise.allSettled`), so one failed call does not drop the rest of a batch. Leaguepedia: every wiki request of the main worker goes through one queue spaced 3 s apart, with a 60 s timeout and up to 5 attempts; unbounded Cargo queries answer 503, so stats are pulled in bounded windows. lolesports: 8 s timeout per request, and the result is a tagged value (`ok`, `empty`, `disabled`, `error`) rather than a throw, so a poll can keep the last good data on any failure. Twitch: 10 s timeout per request.

## Diagnostics

- `LOG_LEVEL=debug` in `/opt/prosbase/.env` adds a line per BullMQ job and per skipped loop tick. Restart the service to apply it.
- `docker kill -s SIGUSR2 <container>` (list them with `docker ps --filter label=service=prosbase-worker`) asks a worker for a heap snapshot (`apps/worker`, heap-snapshot module). Two snapshots taken some time apart, compared in Chrome DevTools, show what is piling up; writing one pauses the process for a few seconds.
- Worker healthchecks read a heartbeat file the process writes every 30 seconds while Redis answers and its consumers run; the container turns unhealthy once the file is older than 90 seconds. Docker does not restart an unhealthy container by itself: the status gates the deploy's `--wait` and shows in `docker ps`.
