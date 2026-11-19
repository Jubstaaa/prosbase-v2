import IORedis from 'ioredis'
import { env } from './env.ts'
import { logConnectionErrors } from './worker-events.ts'

export const dataRedis = new IORedis(env.REDIS_URL)

// The API's response cache lives in its own LRU instance; workers only touch it to invalidate.
export const cacheRedis = new IORedis(env.CACHE_REDIS_URL ?? env.REDIS_URL)

logConnectionErrors('data', dataRedis)
logConnectionErrors('cache', cacheRedis)
