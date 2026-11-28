const LEADERBOARD_CACHE_PREFIX = 'leaderboard'

export const SHARED_REDIS_KEYS = {
    leaderboardCachePattern: `${LEADERBOARD_CACHE_PREFIX}:*`,

    leaderboardCachePrefix: LEADERBOARD_CACHE_PREFIX,
    liveStreams: 'streams:live',
} as const
