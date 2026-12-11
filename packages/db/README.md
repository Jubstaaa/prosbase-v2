# @prosbase/db

The Postgres schema (Drizzle ORM), the shared database connection, a few shared queries (peaks, match history) and the Redis client factory every process uses.

| Import               | What                                                                                                                                                                |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `@prosbase/db`       | `db` (Drizzle over `postgres`), the `Database` type, every table, peak and match-history helpers                                                                    |
| `@prosbase/db/redis` | `createRedisClient(role)`: picks `REDIS_URL` or `CACHE_REDIS_URL` and the connection options per role (queue, data, response cache, cache invalidation, rate limit) |

## Schema changes

Every schema change ships as a versioned migration in `drizzle/`: change `src/schema`, run `bun run db:generate` (root), review the SQL and commit it with the change. Production applies pending migrations with `drizzle-kit migrate` in the `migrate` service on each deploy (`Dockerfile`); locally `bun run db:migrate` (root) does the same. CI fails when `src/schema` and `drizzle/` disagree (`bun run db:drift`).

- Changes must be additive per release (new table, nullable column, index); drops and renames ship one release later, so a rollback still runs against the newer schema. A rename that drizzle-kit writes as a drop plus an add is edited into `ALTER ... RENAME` before committing.
- `0000_extensions.sql` installs `pg_trgm` (the trigram search indexes need it) and sets the similarity threshold; `0002_table_settings.sql` makes `summoners_match_info` analyze after 0.5% of its rows change. Settings like these go into a custom migration (`drizzle-kit generate --custom`).
- A database built before these migrations existed (by the old `drizzle-kit push`) already has the baseline's tables. Mark `0001_baseline` as applied once, then `drizzle-kit migrate` runs only what follows it: insert its row into `drizzle.__drizzle_migrations` (`hash` = SHA-256 of `drizzle/0001_baseline.sql`, `created_at` = its `when` in `drizzle/meta/_journal.json`). `0000_extensions` is older, so it is skipped; it only repeats settings such a database already has.
- A data fix that has to run before a schema change (for example, removing duplicates before a unique index) goes into the same migration, before the DDL.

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

| Script                               | Does                                                          |
| ------------------------------------ | ------------------------------------------------------------- |
| `bun run db:migrate` (root)          | Apply pending migrations to the local database                |
| `bun run db:generate` (root)         | Write a migration for a schema change                         |
| `bun run db:drift` (root)            | Fail when the schema and the migrations disagree (CI runs it) |
| `bun run test`                       | vitest                                                        |
| `bun run type-check`, `bun run lint` |                                                               |

Reads `DATABASE_URL` (connection and drizzle-kit), `REDIS_URL` and `CACHE_REDIS_URL` (Redis factory).
