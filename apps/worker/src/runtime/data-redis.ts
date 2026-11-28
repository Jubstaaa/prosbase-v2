import { createRedisClient } from '@prosbase/db/redis'

import { logConnectionErrors } from './worker-events.ts'

export const dataRedis = createRedisClient('data')

export const cacheRedis = createRedisClient('cache-invalidation')

logConnectionErrors('data', dataRedis)
logConnectionErrors('cache', cacheRedis)
