import { createRedisClient } from '@prosbase/db/redis'

import { logOutages } from './redis-outages.ts'

export const redis = createRedisClient('data')
logOutages('data', redis)

export const cacheRedis = createRedisClient('response-cache')
logOutages('response-cache', cacheRedis)

export const rateLimitRedis = createRedisClient('rate-limit')
logOutages('rate-limit', rateLimitRedis)
