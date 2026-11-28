import { afterEach, beforeEach, describe, expect, spyOn, test } from 'bun:test'
import { Hono } from 'hono'

import type { CacheStore } from './cache.ts'

import { createLogger } from '../logger.ts'
import { cacheRedis, redis } from '../test/setup.ts'
import { createCache, invalidatePlayerCaches, queryKey } from './cache.ts'

const log = createLogger('cache')

function failingStore(): CacheStore {
    return {
        get: () => Promise.reject(new Error('redis down')),
        set: () => Promise.reject(new Error('redis down')),
    }
}

function memoryStore() {
    const entries = new Map<string, { ttlSeconds: number; value: string }>()
    const store: CacheStore = {
        get: key => Promise.resolve(entries.get(key)?.value ?? null),
        set: (key, value, _mode, ttlSeconds) => {
            entries.set(key, { ttlSeconds, value })
            return Promise.resolve()
        },
    }
    return { entries, store }
}

describe('cache middleware', () => {
    test('a miss runs the handler, stores the body and sets the edge TTL', async () => {
        const { entries, store } = memoryStore()
        const cache = createCache(store)
        let calls = 0
        const app = new Hono().get(
            '/items',
            cache({ edgeTtl: 600, key: () => 'items', ttl: 60 }),
            c => c.json({ calls: ++calls })
        )

        const res = await app.request('/items')

        expect(await res.json()).toEqual({ calls: 1 })
        expect(res.headers.get('Cache-Control')).toBe(
            'public, max-age=600, s-maxage=600, stale-while-revalidate=60'
        )
        expect(entries.get('items')).toEqual({
            ttlSeconds: 60,
            value: '{"calls":1}',
        })
    })

    test('a hit is served from the store without running the handler', async () => {
        const { store } = memoryStore()
        const cache = createCache(store)
        let calls = 0
        const app = new Hono().get(
            '/items',
            cache({ key: () => 'items', ttl: 60 }),
            c => c.json({ calls: ++calls })
        )

        await app.request('/items')
        const res = await app.request('/items')

        expect(await res.json()).toEqual({ calls: 1 })
        expect(calls).toBe(1)
        expect(res.headers.get('Cache-Control')).toContain('max-age=60')
        expect(res.headers.get('Content-Type')).toBe('application/json')
    })

    test('a shouldCache rejection stores nothing and opts out of edge caching', async () => {
        const { entries, store } = memoryStore()
        const cache = createCache(store)
        let calls = 0
        const app = new Hono().get(
            '/items',
            cache({
                edgeTtl: 600,
                key: () => 'items',
                shouldCache: body => body !== '[]',
                ttl: 60,
            }),
            c => {
                calls++
                return c.json([])
            }
        )

        const first = await app.request('/items')
        await app.request('/items')

        expect(first.status).toBe(200)
        expect(first.headers.get('Cache-Control')).toBe('no-store')
        expect(entries.size).toBe(0)
        expect(calls).toBe(2)
    })

    test('shouldCache can read what the handler put on the context', async () => {
        const { entries, store } = memoryStore()
        const cache = createCache(store)
        const app = new Hono<{ Variables: { degraded: boolean } }>().get(
            '/items',
            cache({
                edgeTtl: 600,
                key: () => 'items',
                shouldCache: (_body, c) => !c.get('degraded'),
                ttl: 60,
            }),
            c => {
                c.set('degraded', true)
                return c.json({ ok: true })
            }
        )

        const res = await app.request('/items')

        expect(res.headers.get('Cache-Control')).toBe('no-store')
        expect(entries.size).toBe(0)
    })

    test('non-200 responses are not stored', async () => {
        const { entries, store } = memoryStore()
        const cache = createCache(store)
        const app = new Hono().get(
            '/items',
            cache({ key: () => 'items', ttl: 60 }),
            c => c.json({ error: 'Not found' }, 404)
        )

        const res = await app.request('/items')

        expect(res.status).toBe(404)
        expect(res.headers.get('Cache-Control')).toBeNull()
        expect(entries.size).toBe(0)
    })

    test('a store outage degrades to uncached responses and is logged once, not per request', async () => {
        const logged = spyOn(log, 'error')
        const cache = createCache(failingStore())
        const app = new Hono().get(
            '/items',
            cache({ key: () => 'items', ttl: 60 }),
            c => c.json({ ok: true })
        )

        const res = await app.request('/items')
        await app.request('/items')

        expect(res.status).toBe(200)
        expect(await res.json()).toEqual({ ok: true })
        expect(logged).toHaveBeenCalledTimes(1)
        expect(String(logged.mock.calls[0]?.[1])).toContain(
            'Read failed for items'
        )
        logged.mockRestore()
    })

    test('a store that recovers is reported, and a later outage is logged again', async () => {
        const logged = spyOn(log, 'error')
        const recovered = spyOn(log, 'info')
        let down = true
        const store: CacheStore = {
            get: () =>
                down
                    ? Promise.reject(new Error('redis down'))
                    : Promise.resolve(null),
            set: () =>
                down
                    ? Promise.reject(new Error('redis down'))
                    : Promise.resolve(),
        }
        const cache = createCache(store)
        const app = new Hono().get(
            '/items',
            cache({ key: () => 'items', ttl: 60 }),
            c => c.json({ ok: true })
        )

        await app.request('/items')
        down = false
        await app.request('/items')
        down = true
        await app.request('/items')

        expect(recovered).toHaveBeenCalledWith('Store reachable again')
        expect(logged).toHaveBeenCalledTimes(2)
        logged.mockRestore()
        recovered.mockRestore()
    })

    test('an edge TTL of 0 caches at the origin but never marks the response public', async () => {
        const { entries, store } = memoryStore()
        const cache = createCache(store)
        let calls = 0
        const app = new Hono().get(
            '/private',
            cache({ edgeTtl: 0, key: () => 'private', ttl: 30 }),
            c => c.json({ calls: ++calls })
        )

        const miss = await app.request('/private')
        const hit = await app.request('/private')

        expect(calls).toBe(1)
        expect(entries.has('private')).toBe(true)
        expect(miss.headers.get('Cache-Control')).toBe('private, no-store')
        expect(hit.headers.get('Cache-Control')).toBe('private, no-store')
    })

    test('concurrent misses share one handler run', async () => {
        const { store } = memoryStore()
        const cache = createCache(store)
        let calls = 0
        const app = new Hono().get(
            '/items',
            cache({ key: () => 'items', ttl: 60 }),
            async c => {
                calls++
                await Bun.sleep(10)
                return c.json({ ok: true })
            }
        )

        const responses = await Promise.all([
            app.request('/items'),
            app.request('/items'),
            app.request('/items'),
        ])

        expect(calls).toBe(1)
        expect(await Promise.all(responses.map(res => res.json()))).toEqual([
            { ok: true },
            { ok: true },
            { ok: true },
        ])
    })
})

describe('queryKey', () => {
    const keyOf = async (url: string, allowed?: string[]) => {
        let key = ''
        const app = new Hono().get('*', c => {
            key = queryKey('list', allowed)(c)
            return c.body(null)
        })
        await app.request(url)
        return key
    }

    test('ignores the host and the order of params', async () => {
        expect(await keyOf('http://a.test/api/list?b=2&a=1', ['a', 'b'])).toBe(
            await keyOf('http://b.test/api/list?a=1&b=2', ['a', 'b'])
        )
    })

    test('drops params that are not whitelisted', async () => {
        expect(await keyOf('/api/list?page=2&x=1', ['page'])).toBe(
            'list:/api/list:page=2'
        )
        expect(await keyOf('/api/list?x=1')).toBe('list:/api/list:')
    })

    test('keeps explicit values distinct from absent ones', async () => {
        expect(await keyOf('/api/list?region=all', ['region'])).not.toBe(
            await keyOf('/api/list', ['region'])
        )
    })

    test('separates paths under one prefix', async () => {
        expect(await keyOf('/api/players/faker')).not.toBe(
            await keyOf('/api/players/faker/stats')
        )
    })
})

describe('invalidatePlayerCaches', () => {
    const scanStream = cacheRedis.scanStream

    beforeEach(() => {
        redis.entries.clear()
        cacheRedis.entries.clear()
    })
    afterEach(() => {
        cacheRedis.scanStream = scanStream
    })

    test('drops player keys and the leaderboard pointers, and nothing else', async () => {
        cacheRedis.entries.set('players:/api/players/faker:', '{}')
        cacheRedis.entries.set('lbsnap:abc:cur', '1')
        cacheRedis.entries.set('lbsnap:abc:1', '[]')
        cacheRedis.entries.set('probuilds:patches', '[]')
        redis.entries.set('overlay:state', '{}')

        await invalidatePlayerCaches()

        expect([...cacheRedis.entries.keys()].sort()).toEqual([
            'lbsnap:abc:1',
            'probuilds:patches',
        ])
        expect([...redis.entries.keys()]).toEqual(['overlay:state'])
    })

    test('drops every response family that shows player data', async () => {
        const dropped = [
            'players:/api/players:page=1',
            'players:/api/players/faker/stats:',
            'leaderboard:/api/leaderboard:region=kr',
            'search:faker',
            'meta:/players/faker',
            'live:player:faker',
            'pentakills:/api/pentakills:page=2',
            'ghosts:/api/ghosts:region=euw',
            'game-data:/api/game-data/teams/t1:',
            'lbsnap:abc:cur',
            'lbsnap:def:cur',
        ]
        const kept = [
            'lbsnap:abc:1',
            'lbsnap:abc:cursor',
            'probuilds:patches',
            'champions:popular:10',
            'esports:/api/esports/tournaments:',
            'streams:/api/streams:',
            'playersonline',
            'old-players:x',
        ]
        for (const key of [...dropped, ...kept])
            cacheRedis.entries.set(key, '{}')

        await invalidatePlayerCaches()

        expect([...cacheRedis.entries.keys()].sort()).toEqual([...kept].sort())
    })

    test('an empty cache is not an error', async () => {
        await expect(invalidatePlayerCaches()).resolves.toBeUndefined()
        expect(cacheRedis.entries.size).toBe(0)
    })

    test('one failing pattern does not stop the others from being dropped', async () => {
        const logged = spyOn(log, 'error')
        cacheRedis.entries.set('players:/api/players/faker:', '{}')
        cacheRedis.entries.set('search:faker', '[]')
        cacheRedis.scanStream = (options: { match: string }) => {
            if (options.match === 'players:*') throw new Error('redis busy')
            return scanStream(options)
        }

        await invalidatePlayerCaches()

        expect([...cacheRedis.entries.keys()]).toEqual([
            'players:/api/players/faker:',
        ])
        expect(logged).toHaveBeenCalledTimes(1)
        logged.mockRestore()
    })

    test('a cache outage is logged and does not reject', async () => {
        const logged = spyOn(log, 'error')
        cacheRedis.scanStream = () => {
            throw new Error('redis down')
        }

        await expect(invalidatePlayerCaches()).resolves.toBeUndefined()
        expect(logged).toHaveBeenCalled()

        logged.mockRestore()
    })
})

describe('queryKey with repeated params', () => {
    test('uses only the first value, so repeating a param cannot mint new keys', async () => {
        const keys: string[] = []
        const app = new Hono().get('/list', c => {
            keys.push(queryKey('list', ['page'])(c))
            return c.text('ok')
        })

        await app.request('/list?page=1')
        await app.request('/list?page=1&page=1')
        await app.request('/list?page=1&page=2&page=3')

        expect(new Set(keys).size).toBe(1)
    })
})
