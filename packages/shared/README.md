# @prosbase/shared

Types shared by the API, web, desktop and workers, plus small pieces of runtime code that more than one of them needs.

- **Types**: API response shapes (players, leaderboard, probuilds, esports, overlay, streams, search, ...) and Riot API response types.
- **Logger** (`@prosbase/shared/logger`): the pino setup every process uses, `LOG_LEVELS`, and `sharedLogger()` through which shared packages log under the host process's name.
- **Overlay schema** (`@prosbase/shared/overlay-schema`): the zod schema the API validates overlay state with, and the pro player fields the desktop checks its Rust results against.
- **Redis keys** (`SHARED_REDIS_KEYS`): keys one process writes and another reads. Production data lives under these strings; never change one without a migration.
- **Helpers**: player slugs, `normalizeSiteUrl`, Data Dragon fetches, `postDiscordWebhook`, regions and queue constants.

Reads `LOG_LEVEL` (logger) and nothing else. Scripts: `test`, `type-check`, `lint`.
