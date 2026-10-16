import IORedis from 'ioredis'

const REDIS_URL = process.env.REDIS_URL ?? 'redis://localhost:6379'

export const dataRedis = new IORedis(REDIS_URL)

// The API's response cache lives in its own LRU instance; workers only touch it to invalidate.
export const cacheRedis = new IORedis(process.env.CACHE_REDIS_URL || REDIS_URL)
