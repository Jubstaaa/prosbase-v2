import IORedis from 'ioredis'
import { logConnectionErrors } from './worker-events.ts'

export const redis = new IORedis(process.env.REDIS_URL ?? 'redis://localhost:6379', {
    maxRetriesPerRequest: null,
}) as any

logConnectionErrors('queue', redis)
