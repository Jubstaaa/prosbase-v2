# Architecture

How the processes fit together and the conventions they share. The [README](../README.md#architecture) has the overview diagram and the table of which data lives where; this page is the next level down. Everything here is taken from the code; when the code changes, change this page in the same pull request.

## Processes

| Process          | Entry point                  | Production service | Talks to                                                                   |
| ---------------- | ---------------------------- | ------------------ | -------------------------------------------------------------------------- |
| API              | `apps/api/src/index.ts`      | `api`              | Postgres, Mongo, Redis, cache-redis, Riot API, lolesports, Spaces, Discord |
| Main worker      | `apps/worker/src/index.ts`   | `worker`           | Postgres, Redis, cache-redis, Riot API, Leaguepedia, Twitch                |
| Match worker     | `apps/worker/src/match.ts`   | `match-worker`     | Postgres, Mongo, Redis (queue), Riot API                                   |
| Esports worker   | `apps/worker/src/esports.ts` | `esports-worker`   | Redis, Postgres (recording), lolesports, Discord                           |
| Web server       | `apps/web/server/index.ts`   | `web`              | API (proxies `/api`), Fandom and Data Dragon images (proxies `/img`)       |
| Schema migration | `packages/db/Dockerfile`     | `migrate`          | Postgres, as the owner role; runs once per deploy and exits                |

The three worker processes share one image and one codebase and differ only in the entry point. They are separate so that a memory-heavy job in the main worker cannot stall match processing into BullMQ lock expiry, and so that the unofficial lolesports polling stays apart from the Riot API work.

## Queues and schedules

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

| Loop                                              | Process        | Every                                         | Does                                                                                                                                                                                                                                                                                                                                            |
| ------------------------------------------------- | -------------- | --------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Leaguepedia leagues, teams, team-leagues, players | main worker    | 24 h, first run 5 s after boot, in that order | Imports and updates esports entities from Leaguepedia's Cargo API. One sequence, so team-leagues and players only run once teams are stored, and are skipped for the run when teams (or, for team-leagues, leagues) fail. Last success per step is kept in Redis (`esports-sync:last-success`); each run warns about a step older than two days |
| Leaguepedia stats                                 | main worker    | 6 h, first run after 90 s                     | Pulls recent pro game scoreboards into `scoreboard_players`                                                                                                                                                                                                                                                                                     |
| `esports-schedule`                                | esports worker | 1 min                                         | Schedule of tracked leagues plus `getLive`; announces newly live matches on Discord                                                                                                                                                                                                                                                             |
| `esports-live`                                    | esports worker | 10 s                                          | Live snapshots and game events of running games; stops recording a game's events after 90 failed polls in a row (about 15 min), and stays stopped while the schedule still lists it as live                                                                                                                                                     |
| `esports-catalog`                                 | esports worker | 6 h                                           | Tournaments of the tracked leagues                                                                                                                                                                                                                                                                                                              |
| `esports-recorder`                                | esports worker | 10 min                                        | Records finished series into `esports_games` and frames (off with `ESPORTS_RECORD=false`)                                                                                                                                                                                                                                                       |
| `esports-win-model`                               | esports worker | 24 h                                          | Retrains the live win-probability model and stores it only if it beats the baseline (off with `ESPORTS_RECORD=false`)                                                                                                                                                                                                                           |

One-off scripts (backfills for esports games, archived peaks and Leaguepedia stats history, and a manual Leaguepedia entity sync) live in the worker package and are run by hand.

## Caching layers

From the browser inwards:

1. **Cloudflare edge.** The API's cache middleware sets `Cache-Control: public, max-age=N, s-maxage=N, stale-while-revalidate=60` on cacheable responses and reduces `Vary` to `Accept-Encoding` (CORS would otherwise add `Vary: Origin`, which stops Cloudflare from caching). Routes behind auth use an edge TTL of 0, which sends `private, no-store`; every admin response is `no-store`.
2. **cache-redis.** The same middleware stores the response body under a key built from the path and an allow-list of query parameters, sorted, so unknown parameters cannot mint new keys. TTLs are per route, from 30 s (live game, streams) to an hour (static game data). It is a separate Redis with `allkeys-lru`, so a traffic spike evicts cache entries instead of filling the `noeviction` Redis that queues depend on. Without `CACHE_REDIS_URL` it falls back to `REDIS_URL`.
3. **Worker-written Redis data.** The esports worker and the stream-status job write finished JSON to the main Redis with TTLs that outlive several missed runs, so a failed poll keeps serving the last good data instead of overwriting it with nothing.

The web server's `/img` image proxy is a separate path to the edge. Its responses end in `.webp`, so Cloudflare caches them by extension, and the zone's "Cache HTML documents (respect origin Cache-Control)" rule matches `/img/*` too, so the origin's `Cache-Control` decides: 30 days plus `stale-while-revalidate` for a Fandom URL with a cache-buster (`?cb=`), a day for one without, a week for splashes. Nothing is `immutable`: Fandom's `revision/latest` is whatever the wiki holds now, `cb` included, so a vandalised upload must age out. The zone's "Strip query string from HTML documents" transform leaves `/img/` alone, so `cb` reaches the proxy and stays in the edge cache key, and Smart Tiered Cache lets one upper-tier data centre fill the others instead of each asking the origin. Behind the edge, an in-memory LRU (16 MiB; splashes a day, wiki images an hour) shares one upstream fetch among concurrent misses, keyed by the upstream URL without `cb`, so made-up revisions cannot mint entries; a `cb` newer than the cached copy's fetch time (and not in the future) fetches it once more. Paths it does not serve answer 404 cached for an hour, a missing upstream image (Data Dragon answers 403 for one) 404 for five minutes, logged, and a Fandom upload's copy in memory is dropped, a copy kept because its refetch failed or its lane was full 200 for five minutes (logged as `[web] image proxy failed`), otherwise a full lane 503 `no-store` with `Retry-After: 5`, and any other upstream failure 502 `no-store`; the 503 and 502 stay out of every cache. The URL contract (add-only widths, purging `/img/` after a transcode change) is in [apps/web/README.md](../apps/web/README.md).

Invalidation: after admin writes the API deletes the player-related cache patterns; the leaderboard job deletes cached leaderboard responses once fresh ranks are stored. Shared key names that one process writes and another reads live in `packages/shared` (`SHARED_REDIS_KEYS`) and `packages/lolesports` (`ESPORTS_KEYS`); production data sits under those exact strings, so they never change without a migration.

## Rate limiting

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

**Outbound.**

- **Riot API** (`packages/riot-api`, see its README): twisted retries once on 429; every call is raced against a 15 s timeout. Jobs fan out in fixed-size groups (`chunk` + `Promise.allSettled`), so one failed call does not drop the rest of a batch.
- **Leaguepedia**: every wiki request of the main worker goes through one queue spaced 3 s apart, with a 60 s timeout and up to 5 attempts, and identifies itself with a `User-Agent`. Unbounded Cargo queries answer 503, so stats are pulled in bounded windows.
- **lolesports**: 8 s timeout per request; the result is a tagged value (`ok`, `empty`, `disabled`, `error`) rather than a throw, so a poll can keep the last good data on any failure.
- **Twitch**: 10 s timeout per request.

## Logging

pino, JSON on stdout, written synchronously so Docker's json-file driver keeps every line even when a process exits right after logging. Each line carries `service` (`api`, `worker`, ...) and `module` (the queue, loop or middleware name), ISO time, and errors under `err` with their cause chain. URLs in fetch errors are redacted, since a Discord webhook URL is a secret.

- `LOG_LEVEL` (default `info`) is validated by both env schemas. `debug` adds a line per BullMQ job and per skipped loop tick.
- The API writes one `request` line per request (method, path, status, duration), except `/api/health`.
- Shared packages (`db`, `match-db`) log through the host process's logger, registered at startup, so a line shows which container it came from.
- Outages are logged once when they start and once when they end (Redis connections, cache store, rate-limit store), not once per request.

## Error handling conventions

- **Fail fast at startup.** Each process parses its environment with zod (`apps/api/src/env.ts`, `apps/worker/src/runtime/env.ts`, `apps/web/server/env.ts`) and exits with a message naming the missing or malformed keys. A malformed `ADMIN_TOTP_SECRET` also stops the API at startup, so the deploy's health check rolls the release back.
- **Validate at the boundary.** API request bodies and strict queries go through zod (`@hono/zod-validator`) and answer `400` with the first failing field. Public list routes parse their parameters leniently and fall back to defaults.
- **One error shape.** The API's `onError` turns an `HTTPException` into `{ "error": message }` with its status and logs anything else before answering `500 { "error": "Internal server error" }`.
- **Degrade, don't fail, on optional infrastructure.** A cache outage serves uncached responses; cache invalidation after a committed write never rejects; optional features (Twitch, Spaces uploads, Discord, the overlay) switch themselves off when their keys are empty.
- **Never swallow.** A `catch` either rethrows, returns a typed failure the caller handles, or logs with `err`. Worker jobs that throw are logged by the worker supervisor and retried by BullMQ where they have attempts; loops log and continue.
- **Liveness.** Worker containers are healthy only while their heartbeat file is fresh, which requires Redis to answer and every consumer to run. On SIGTERM a worker drains its consumers, then closes its connections, inside the 30 s grace period.
