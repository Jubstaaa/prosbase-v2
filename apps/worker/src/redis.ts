import IORedis from 'ioredis'
import { env } from './env.ts'
import { logConnectionErrors } from './worker-events.ts'

export const redis = new IORedis(env.REDIS_URL, {
    maxRetriesPerRequest: null,
}) as any

logConnectionErrors('queue', redis)
