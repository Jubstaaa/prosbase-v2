# @prosbase/shared

Types shared by the API, web, desktop and workers, plus small pieces of runtime code that more than one of them needs.

Import from a subpath; the package root only carries the Data Dragon fetches.

- **Types**: `@prosbase/shared/api` (pagination, Riot API response types, route meta, search results), `@prosbase/shared/player` (players, leaderboard, probuilds, streams, champion stats), `@prosbase/shared/esports` (esports and overlay shapes).
- **Logger** (`@prosbase/shared/logger`): the pino setup every process uses, `LOG_LEVELS`, and `sharedLogger()` through which shared packages log under the host process's name.
- **Overlay schema** (`@prosbase/shared/overlay-schema`): the zod schema the API validates overlay state with, and the pro player fields the desktop checks its Rust results against.
- **Redis keys** (`@prosbase/shared/redis-keys`, `SHARED_REDIS_KEYS`): keys one process writes and another reads. Production data lives under these strings; never change one without a migration.
- **Helpers**: `@prosbase/shared/slug`, `/site-url` (`normalizeSiteUrl`), `/discord` (`postDiscordWebhook`), `/constants` (regions, ranks, roles, queue id); Data Dragon fetches from the root.

Reads `LOG_LEVEL` (logger) and nothing else. Scripts: `test`, `type-check`, `lint`.
