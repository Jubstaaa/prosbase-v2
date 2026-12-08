# @prosbase/db

The Postgres schema (Drizzle ORM), the shared database connection, a few shared queries (peaks, match history) and the Redis client factory every process uses.

| Import               | What                                                                                                                                                                |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `@prosbase/db`       | `db` (Drizzle over `postgres`), the `Database` type, every table, peak and match-history helpers                                                                    |
| `@prosbase/db/redis` | `createRedisClient(role)`: picks `REDIS_URL` or `CACHE_REDIS_URL` and the connection options per role (queue, data, response cache, cache invalidation, rate limit) |

## Schema changes

There are no migration files. `drizzle-kit push` diffs `src/schema` against the database and applies the difference, locally through `bun run db:push` (root) and in production through the `migrate` service on every deploy (`Dockerfile`: `scripts/ensure-extensions.ts`, then `scripts/push.sh`). So SQL written anywhere else is never applied, a renamed column is a drop plus an add unless done in two deploys, and a unique index over existing duplicates fails the deploy.

- Changes must be additive per release (new table, nullable column, index); drops and renames ship one release later, so a rollback still runs against the newer schema.
- `scripts/ensure-extensions.ts` installs `pg_trgm` (the trigram search indexes need it), sets the similarity threshold and sets `summoners_match_info` to analyze after 0.5% of its rows change. Push cannot install extensions. It runs before push, so on an empty database the table does not exist yet: the analyze setting is skipped and applied on the next run (the next deploy; `db:setup` runs it again after push itself).
- `scripts/push.sh` wraps `drizzle-kit push`, which runs its statements one by one, logs a failing one and still exits 0. The wrapper fails unless drizzle printed its own success line, so a deploy never continues on a half-applied schema.
- A data fix that has to run before a push (for example, removing duplicates before a unique index) is a script run by hand and removed after it has run; the git history keeps the earlier ones.

## Postgres client

The apps use postgres.js 4 through Drizzle, which overrides the parsers for `timestamp`, `timestamptz` and `date` and the `jsonb` serializer; `src/connection.test.ts` fails if an upgrade stops honouring that. postgres.js 4 lets the server type every parameter, so in raw SQL (`` sql`...` ``, `db.execute`) pass a timestamp as an ISO string (`date.toISOString()`), never a `Date`.

## Roles

In production the app processes connect as `prosbase_app`, which can read and write rows but not change tables; only `migrate` connects as the owner. Setup: [Server prerequisites](../../scripts/README.md#server-prerequisites).

## Connections

Each process sets `PGAPPNAME` to its name (`migrate`, `api`, `worker`, `match-worker`, `esports-worker`), which postgres.js and drizzle-kit send as `application_name`. To see who holds connections:

```bash
docker compose -f compose.prod.yaml exec postgres psql -U prosbase -c "SELECT application_name, state, count(*) FROM pg_stat_activity WHERE datname = 'prosbase' GROUP BY 1, 2 ORDER BY 3 DESC"
```

## Scripts

| Script                                         | Does                                                                                   |
| ---------------------------------------------- | -------------------------------------------------------------------------------------- |
| `bun run db:setup` (root)                      | `ensure-extensions.ts`, push, `ensure-extensions.ts` again, against the local database |
| `bun run db:push` / `bun run db:studio` (root) | Push the schema / open Drizzle Studio                                                  |
| `bun run test`                                 | `bun test`                                                                             |
| `bun run type-check`, `bun run lint`           |                                                                                        |

Reads `DATABASE_URL` (connection and drizzle-kit), `REDIS_URL` and `CACHE_REDIS_URL` (Redis factory).
