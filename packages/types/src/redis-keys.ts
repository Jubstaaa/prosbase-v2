// Redis keys one process writes and another reads (worker ↔ API). Production data lives
// under these exact strings, so a value here never changes without a migration.
const LEADERBOARD_CACHE_PREFIX = 'leaderboard'

export const SHARED_REDIS_KEYS = {
    // Written by the worker's stream-status job, read by the API's streams endpoints.
    liveStreams: 'streams:live',
    // The API caches leaderboard responses under this prefix; the worker's leaderboard
    // update drops them all once fresh ranks are stored.
    leaderboardCachePrefix: LEADERBOARD_CACHE_PREFIX,
    leaderboardCachePattern: `${LEADERBOARD_CACHE_PREFIX}:*`,
} as const
