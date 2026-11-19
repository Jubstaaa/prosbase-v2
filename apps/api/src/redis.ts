import Redis from 'ioredis'
import { env } from './env.ts'

export const redis = new Redis(env.REDIS_URL)

// Response cache lives in its own LRU instance so a traffic spike can never fill the
// noeviction Redis that BullMQ and worker-written data depend on.
export const cacheRedis = new Redis(env.CACHE_REDIS_URL ?? env.REDIS_URL, {
    enableOfflineQueue: false,
    maxRetriesPerRequest: 1,
})
