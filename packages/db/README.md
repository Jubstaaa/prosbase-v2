# @prosbase/db

The Postgres schema (Drizzle ORM), the shared database connection, a few shared queries (peaks, match history) and the Redis client factory every process uses.

| Import                | What                                                                                                                                                                |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `@prosbase/db`        | `db` (Drizzle over `postgres`), the `Database` type, every table, peak and match-history helpers                                                                    |
| `@prosbase/db/schema` | The tables only (`src/schema/`, one file per area)                                                                                                                  |
| `@prosbase/db/redis`  | `createRedisClient(role)`: picks `REDIS_URL` or `CACHE_REDIS_URL` and the connection options per role (queue, data, response cache, cache invalidation, rate limit) |

## Schema changes

There are no migration files. `drizzle-kit push` diffs `src/schema` against the database and applies the difference, locally through `bun run db:push` (root) and in production through the `migrate` service on every deploy (`Dockerfile`: `scripts/ensure-extensions.ts`, then `scripts/push.sh`).

- Changes must be additive per release (new table, nullable column, index); drops and renames ship one release later, so a rollback still runs against the newer schema. See [CONTRIBUTING.md](../../CONTRIBUTING.md#database-schema).
- `scripts/ensure-extensions.ts` installs `pg_trgm` (the trigram search indexes need it), sets the similarity threshold and sets `summoners_match_info` to analyze after 0.5% of its rows change. Push cannot install extensions. It runs before push, so on an empty database the table does not exist yet: the analyze setting is skipped and applied on the next run (the next deploy; `db:setup` runs it again after push itself).
- `scripts/push.sh` wraps `drizzle-kit push`, which runs its statements one by one, logs a failing one and still exits 0. The wrapper fails unless drizzle printed its own success line, so a deploy never continues on a half-applied schema.
- `scripts/dedupe-match-info.ts` is the example of a data fix run by hand before a push that adds a unique index. It changes nothing without `--apply`.

## Roles

In production the app processes and the web build connect as `prosbase_app`, which can read and write rows but not change tables; only `migrate` connects as the owner. The preview stack uses the read-only `prosbase_ro`. Setup: [docs/operations.md](../../docs/operations.md#server-prerequisites-not-in-this-repo).

## Scripts

| Script                                         | Does                                                                                   |
| ---------------------------------------------- | -------------------------------------------------------------------------------------- |
| `bun run db:setup` (root)                      | `ensure-extensions.ts`, push, `ensure-extensions.ts` again, against the local database |
| `bun run db:push` / `bun run db:studio` (root) | Push the schema / open Drizzle Studio                                                  |
| `bun run test`                                 | `bun test`                                                                             |
| `bun run type-check`, `bun run lint`           |                                                                                        |

Reads `DATABASE_URL` (connection and drizzle-kit), `REDIS_URL` and `CACHE_REDIS_URL` (Redis factory).
