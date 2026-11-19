import { createRedisClient } from '@prosbase/db/redis'

export const redis = createRedisClient('data')

export const cacheRedis = createRedisClient('response-cache')

export const rateLimitRedis = createRedisClient('rate-limit')
