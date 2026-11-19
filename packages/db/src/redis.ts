import Redis, { type RedisOptions } from 'ioredis'

const DEFAULT_REDIS_URL = 'redis://localhost:6379'

export type RedisRole = 'data' | 'queue' | 'response-cache' | 'cache-invalidation'

const ROLE_OPTIONS: Record<RedisRole, RedisOptions> = {
    data: {},
    // BullMQ blocks on its connection and refuses one that gives up on a command.
    queue: { maxRetriesPerRequest: null },
    // Request handlers fall back to the database on a cache miss, so a dead cache must fail
    // fast instead of holding every request in the offline queue until it reconnects.
    'response-cache': { enableOfflineQueue: false, maxRetriesPerRequest: 1 },
    // Invalidation runs inside a background job that can wait out a reconnect.
    'cache-invalidation': {},
}

type RedisEnv = Record<string, string | undefined>

export function redisConfig(role: RedisRole, env: RedisEnv = process.env): { url: string; options: RedisOptions } {
    const mainUrl = env.REDIS_URL ?? DEFAULT_REDIS_URL
    // The response cache lives in its own LRU instance so a traffic spike can never fill the
    // noeviction Redis that BullMQ and worker-written data depend on. `||` because an
    // empty CACHE_REDIS_URL means "not configured".
    const isCache = role === 'response-cache' || role === 'cache-invalidation'
    const url = isCache ? env.CACHE_REDIS_URL || mainUrl : mainUrl
    return { url, options: ROLE_OPTIONS[role] }
}

export function createRedisClient(role: RedisRole): Redis {
    const { url, options } = redisConfig(role)
    return new Redis(url, options)
}
