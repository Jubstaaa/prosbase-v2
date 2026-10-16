import Redis from 'ioredis'

const REDIS_URL = process.env.REDIS_URL ?? 'redis://localhost:6379'

export const redis = new Redis(REDIS_URL)

// Response cache lives in its own LRU instance so a traffic spike can never fill the
// noeviction Redis that BullMQ and worker-written data depend on.
export const cacheRedis = new Redis(process.env.CACHE_REDIS_URL || REDIS_URL, {
    enableOfflineQueue: false,
    maxRetriesPerRequest: 1,
})
