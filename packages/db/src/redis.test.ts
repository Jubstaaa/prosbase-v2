import { describe, expect, test } from 'bun:test'

import { redisConfig } from './redis.ts'

describe('redisConfig', () => {
    test('queue connections never give up on a command, as BullMQ requires', () => {
        expect(redisConfig('queue', {}).options.maxRetriesPerRequest).toBeNull()
    })

    test('the response cache fails fast instead of queueing while offline', () => {
        expect(redisConfig('response-cache', {}).options).toEqual({
            enableOfflineQueue: false,
            maxRetriesPerRequest: 1,
        })
    })

    test('rate-limit counters fail fast on the main Redis, where nothing is evicted', () => {
        const env = {
            CACHE_REDIS_URL: 'redis://cache:6379',
            REDIS_URL: 'redis://main:6379',
        }

        expect(redisConfig('rate-limit', env)).toEqual({
            options: { enableOfflineQueue: false, maxRetriesPerRequest: 1 },
            url: 'redis://main:6379',
        })
    })

    test('data and invalidation clients keep the ioredis defaults', () => {
        expect(redisConfig('data', {}).options).toEqual({})
        expect(redisConfig('cache-invalidation', {}).options).toEqual({})
    })

    test('falls back to the local Redis when nothing is configured', () => {
        expect(redisConfig('data', {}).url).toBe('redis://localhost:56379')
        expect(redisConfig('response-cache', {}).url).toBe(
            'redis://localhost:56379'
        )
    })

    test('cache clients use CACHE_REDIS_URL and everything else the main Redis', () => {
        const env = {
            CACHE_REDIS_URL: 'redis://cache:6379',
            REDIS_URL: 'redis://main:6379',
        }

        expect(redisConfig('data', env).url).toBe('redis://main:6379')
        expect(redisConfig('queue', env).url).toBe('redis://main:6379')
        expect(redisConfig('response-cache', env).url).toBe(
            'redis://cache:6379'
        )
        expect(redisConfig('cache-invalidation', env).url).toBe(
            'redis://cache:6379'
        )
    })

    test('an empty CACHE_REDIS_URL falls back to the main Redis', () => {
        const env = { CACHE_REDIS_URL: '', REDIS_URL: 'redis://main:6379' }

        expect(redisConfig('response-cache', env).url).toBe('redis://main:6379')
    })
})
