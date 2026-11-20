# @prosbase/api

The Hono API behind prosbase.com, the dashboard and the desktop Stream Manager. `src/index.ts` mounts every feature's router in one chain under `/api`; the web app's typed client (`hono/client`) is built from the exported `AppType`.

## Layout

```
src/
├── features/<name>/   one folder per URL segment (/players, /ghosts, /admin, …)
│   ├── <name>.routes.ts          the router, exported as `<name>Routes`
│   ├── <name>.service.ts         data access and domain rules
│   └── …                         schemas and helpers only this feature uses, with tests
├── lib/               helpers used by two or more features (errors, pagination, query params,
│                      search filters, …); nothing feature-specific
├── middleware/        cross-cutting middleware: auth, cache, error handler, rate limits,
│                      request log, validators
├── test/setup.ts      test preload: stubs Redis and the database (see "Tests")
└── index.ts, env.ts, logger.ts, redis.ts
```

Code lives next to its only user and moves to `lib/` once a second feature needs it. A feature may import another feature's service (meta reads players, game-data, probuilds and esports), but `lib/` never imports from a feature. Folder, file and router names follow the URL segment, in its plural form; `game-data` (mounted at `/`) and `live-game` (`/live`) are the two exceptions.

## Errors

Services and routes report an expected failure by throwing one of the classes in `src/lib/errors.ts`: `ValidationError` (400), `UnauthorizedError` (401), `NotFoundError` (404), `ConflictError` (409), `TooManyRequestsError` (429), `InternalError` (500 with a message for the client), `UpstreamError` (502) and `UnavailableError` (503). The error handler in `src/middleware/error.ts` maps each to its status and the body `{ "error": message, ...details }`. Anything else is a 500 `{ "error": "Internal server error" }`, which never shows its message. Routes do not build error JSON; only middleware whose options take a response (`bodyLimit`, the rate limiters) does.

- **Naming.** A lookup named `find…` returns `null` when nothing matches; use it where that is a normal answer (page meta, a player's live stream). A lookup named `get…` throws `NotFoundError` instead.
- **Logging.** The handler logs a domain error at its `logLevel`: 4xx not at all, 503 (a known state) at warn, other 5xx at error. A throw can pass `log: false` for an expected state, `context` for fields the log line should carry, and `logMessage` when the line should read differently from the client's message.
- **Naming a 500.** `promise.catch(failsAs('Failed to …'))` gives a failure a message for the client without a try/catch in the route.

## Lists

`src/lib/pagination.ts` builds the three list shapes clients read:

| Shape                            | Used by                                 | Built with          |
| -------------------------------- | --------------------------------------- | ------------------- |
| `{ data, meta: PageMeta }`       | public numbered pages (`?page=&limit=`) | `paginatedResponse` |
| `{ data, meta: CursorMeta }`     | feeds (`?cursor=&limit=`)               | `cursorResponse`    |
| `{ data, pagination: PageInfo }` | dashboard tables                        | `pageInfo`          |

## Tests

`bun test` (from this folder, or `bun run test` at the root). `src/test/setup.ts` replaces Redis with an in-memory fake and the database with a recorder: a test decides what each query answers.

- **Service tests** assert what the service asks for (`whereParams`: the values a query filters on; `whereIncludes`: whether it applies a shared condition such as `visiblePlayerCondition()`) and what it makes of the rows it gets back. They never assert SQL text.
- **SQL builders** (`lib/search-filters.ts`, `lib/fuzzy-search.ts`, `lib/player-slug.ts`, `features/players/visibility.ts`) are tested on the SQL they produce.
- **Error responses.** `src/error-responses.test.ts` pins the exact error responses clients receive.
