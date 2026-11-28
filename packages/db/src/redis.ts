import Redis from 'ioredis'

export const DEFAULT_REDIS_URL = 'redis://localhost:56379'

export type RedisRole =
    'cache-invalidation' | 'data' | 'queue' | 'rate-limit' | 'response-cache'

export interface RedisRoleOptions {
    enableOfflineQueue?: boolean
    maxRetriesPerRequest?: null | number
}

const FAIL_FAST: RedisRoleOptions = {
    enableOfflineQueue: false,
    maxRetriesPerRequest: 1,
}

const ROLE_OPTIONS: Record<RedisRole, RedisRoleOptions> = {
    'cache-invalidation': {},
    'data': {},

    'queue': { maxRetriesPerRequest: null },

    'rate-limit': FAIL_FAST,

    'response-cache': FAIL_FAST,
}

type RedisEnv = Record<string, string | undefined>

export function createRedisClient(role: RedisRole): Redis {
    const { options, url } = redisConfig(role)
    return new Redis(url, options)
}

export function redisConfig(
    role: RedisRole,
    env: RedisEnv = process.env
): { options: RedisRoleOptions; url: string } {
    const mainUrl = env.REDIS_URL ?? DEFAULT_REDIS_URL

    const isCache = role === 'response-cache' || role === 'cache-invalidation'
    const url = isCache ? env.CACHE_REDIS_URL || mainUrl : mainUrl
    return { options: ROLE_OPTIONS[role], url }
}
