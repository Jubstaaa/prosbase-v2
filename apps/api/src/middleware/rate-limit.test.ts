import type Redis from 'ioredis'

import { Hono } from 'hono'
import { RedisStore, type Store } from 'hono-rate-limiter'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'

import { createLogger } from '../logger.ts'
import { type LogSpy, memoryRedis, redis } from '../test/setup.ts'
import {
    createRateLimits,
    ioredisClient,
    ipRateLimit,
    type StoreFactory,
} from './rate-limit.ts'

function from(ip: string) {
    return { headers: { 'CF-Connecting-IP': ip } }
}

function limitedApp(
    limits: ReturnType<typeof createRateLimits>,
    name = 'items',
    limit = 3
) {
    return new Hono().get(
        '/items',
        limits.ipRateLimit(name, limit, 60_000),
        c => c.json({ ok: true })
    )
}

function redisStores(backing = memoryRedis()): StoreFactory {
    return name =>
        new RedisStore({
            client: ioredisClient(backing as unknown as Redis),
            prefix: `ratelimit:${name}:`,
        })
}

describe('ipRateLimit', () => {
    test('a restarted or second process continues the count instead of starting over', async () => {
        const stores = redisStores()
        const before = limitedApp(createRateLimits(stores))
        const after = limitedApp(createRateLimits(stores))

        await before.request('/items', from('198.51.100.1'))
        await before.request('/items', from('198.51.100.1'))
        const last = await after.request('/items', from('198.51.100.1'))
        const over = await after.request('/items', from('198.51.100.1'))

        expect(last.status).toBe(200)
        expect(last.headers.get('RateLimit-Remaining')).toBe('0')
        expect(over.status).toBe(429)
    })

    test('the request past the limit gets 429 with the message and rate-limit headers', async () => {
        const app = new Hono().get(
            '/items',
            createRateLimits(redisStores()).ipRateLimit('items', 2, 60_000, {
                message: 'Slow down.',
            }),
            c => c.json({ ok: true })
        )

        const statuses = []
        for (let i = 0; i < 3; i++)
            statuses.push(
                (await app.request('/items', from('198.51.100.2'))).status
            )
        const res = await app.request('/items', from('198.51.100.2'))

        expect(statuses).toEqual([200, 200, 429])
        expect(res.status).toBe(429)
        expect(await res.json()).toEqual({ error: 'Slow down.' })
        expect(res.headers.get('RateLimit-Limit')).toBe('2')
        expect(res.headers.get('RateLimit-Remaining')).toBe('0')
        expect(Number(res.headers.get('Retry-After'))).toBeGreaterThan(0)
    })

    test('each address and each named limiter keeps its own count', async () => {
        const limits = createRateLimits(redisStores())
        const search = limitedApp(limits, 'search', 1)
        const leaderboard = limitedApp(limits, 'leaderboard', 1)

        await search.request('/items', from('198.51.100.3'))

        expect(
            (await search.request('/items', from('198.51.100.3'))).status
        ).toBe(429)
        expect(
            (await search.request('/items', from('198.51.100.4'))).status
        ).toBe(200)
        expect(
            (await leaderboard.request('/items', from('198.51.100.3'))).status
        ).toBe(200)
    })

    test('the app limiters count in the main Redis under a ratelimit: prefix', async () => {
        redis.entries.clear()
        const app = new Hono().get(
            '/items',
            ipRateLimit('wiring', 5, 60_000),
            c => c.json({ ok: true })
        )

        await app.request('/items', from('198.51.100.5'))
        await app.request('/items', from('198.51.100.5'))

        expect(redis.entries.get('ratelimit:wiring:198.51.100.5')).toBe('2')
    })
})

describe('sharedFailureLimit', () => {
    test('failures from every process add up to one shared lock', async () => {
        const stores = redisStores()
        const apps = [createRateLimits(stores), createRateLimits(stores)].map(
            limits =>
                new Hono().post(
                    '/login',
                    limits.sharedFailureLimit(
                        'login-failures',
                        2,
                        60_000,
                        'Locked.'
                    ),
                    c => c.json({}, 401)
                )
        )

        const statuses = []
        for (const app of [...apps, ...apps])
            statuses.push(
                (await app.request('/login', { method: 'POST' })).status
            )

        expect(statuses).toEqual([401, 401, 429, 429])
    })
})

describe('when the store is unreachable', () => {
    let failing = true
    let decrementFailing = true

    function flakyStores(): StoreFactory {
        const real = redisStores()
        return name => {
            const store = real(name)
            const flaky: Store = {
                ...store,
                decrement: key =>
                    decrementFailing
                        ? Promise.reject(new Error('redis down'))
                        : store.decrement(key),
                increment: key =>
                    failing
                        ? Promise.reject(new Error('redis down'))
                        : store.increment(key),
                init: options => store.init?.(options),
                resetKey: key => store.resetKey(key),
            }
            return flaky
        }
    }

    const log = createLogger('rate-limit')
    let errorLog: LogSpy
    let infoLog: LogSpy

    beforeEach(() => {
        failing = true
        decrementFailing = true
        errorLog = vi.spyOn(log, 'error')
        infoLog = vi.spyOn(log, 'info')
    })
    afterEach(() => {
        errorLog.mockRestore()
        infoLog.mockRestore()
    })

    test('requests go through unlimited and the outage is logged once', async () => {
        const app = limitedApp(createRateLimits(flakyStores()), 'items', 1)

        const statuses = []
        for (let i = 0; i < 4; i++)
            statuses.push(
                (await app.request('/items', from('198.51.100.6'))).status
            )

        expect(statuses).toEqual([200, 200, 200, 200])
        expect(errorLog).toHaveBeenCalledTimes(1)
    })

    test('a fail-closed limiter refuses every request with its usual 429', async () => {
        const limits = createRateLimits(flakyStores())
        const app = new Hono().get(
            '/secret',
            limits.ipRateLimit('secret', 5, 60_000, {
                failClosed: true,
                message: 'Slow down.',
            }),
            c => c.json({ ok: true })
        )
        const publicApp = limitedApp(limits, 'items', 5)

        const res = await app.request('/secret', from('198.51.100.8'))

        expect(res.status).toBe(429)
        expect(await res.json()).toEqual({ error: 'Slow down.' })
        expect(
            (await publicApp.request('/items', from('198.51.100.8'))).status
        ).toBe(200)
        expect(errorLog).toHaveBeenCalledTimes(1)
    })

    test('the shared failure lock fails closed', async () => {
        const app = new Hono().post(
            '/login',
            createRateLimits(flakyStores()).sharedFailureLimit(
                'login-failures',
                100,
                60_000,
                'Locked.'
            ),
            c => c.json({ ok: true })
        )

        const res = await app.request('/login', { method: 'POST' })

        expect(res.status).toBe(429)
        expect(await res.json()).toEqual({ error: 'Locked.' })
    })

    test('a decrement lost to an outage does not fail a successful login', async () => {
        failing = false
        const app = new Hono().post(
            '/login',
            createRateLimits(flakyStores()).sharedFailureLimit(
                'login-failures',
                1,
                60_000,
                'Locked.'
            ),
            c => c.json({ ok: true })
        )

        expect((await app.request('/login', { method: 'POST' })).status).toBe(
            200
        )
    })

    test('limits apply again once the store recovers, and the recovery is logged once', async () => {
        const app = limitedApp(createRateLimits(flakyStores()), 'items', 1)
        await app.request('/items', from('198.51.100.7'))

        failing = false
        decrementFailing = false
        const statuses = []
        for (let i = 0; i < 3; i++)
            statuses.push(
                (await app.request('/items', from('198.51.100.7'))).status
            )

        expect(statuses).toEqual([200, 429, 429])
        expect(infoLog).toHaveBeenCalledTimes(1)
    })
})
