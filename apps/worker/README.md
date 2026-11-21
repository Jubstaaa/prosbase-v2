# @prosbase/worker

Background jobs that fill the databases. One codebase and one Docker image, run as three processes with different entry points in `src/`.

| Entry point  | Production service | Does                                                                                                                                                                |
| ------------ | ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `index.ts`   | `worker`           | BullMQ jobs: leaderboard update, summoner refresh, match collection, ghost discovery, season archive, Twitch stream status; Leaguepedia entity and stats sync loops |
| `match.ts`   | `match-worker`     | Consumes the `match-process` queue: fetches matches and timelines from Riot and writes probuild rows (Postgres) and timeline events (Mongo)                         |
| `esports.ts` | `esports-worker`   | Polls lolesports.com for schedule, live games and frames, publishes them to Redis; records finished series, retrains the win model, posts to Discord                |

The job list with schedules, the loops and the reasons for the split are in [docs/architecture.md](../../docs/architecture.md#queues-and-schedules).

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

One-off scripts live in the package too: backfills for esports games, archived peaks and Leaguepedia stats history, and a manual run of the Leaguepedia entity sync. Read a script's header comment before running it with `bun run <path>`; they write to whatever `DATABASE_URL` points at.

## Environment

| Process        | Required                                      | Optional                                                                                                               |
| -------------- | --------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| Main worker    | `DATABASE_URL`, `RIOT_API_KEY`                | `REDIS_URL`, `CACHE_REDIS_URL` (cache invalidation), `TWITCH_CLIENT_ID`, `TWITCH_OAUTH_TOKEN`, `SITE_URL`, `LOG_LEVEL` |
| Match worker   | `DATABASE_URL`, `MONGODB_URL`, `RIOT_API_KEY` | `REDIS_URL`, `LOG_LEVEL`                                                                                               |
| Esports worker | `DATABASE_URL` unless `ESPORTS_RECORD=false`  | `REDIS_URL`, `ESPORTS_RECORD`, `ESPORTS_DISCORD_WEBHOOK_URL`, `LOLESPORTS_API_KEY`, `SITE_URL`, `LOG_LEVEL`            |

`REDIS_URL` defaults to `redis://localhost:56379` (the dev Redis). Without the Twitch keys the stream-status job logs a warning and skips. `LOG_LEVEL=debug` adds a line per job and per skipped loop tick. In production, `docker compose kill -s SIGUSR2 <service>` writes a heap snapshot ([docs/operations.md](../../docs/operations.md#worker-diagnostics)).
