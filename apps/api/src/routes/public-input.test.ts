import { afterEach, beforeEach, describe, expect, test } from 'bun:test'
import { app } from '../index.ts'
import { cacheRedis, database, redis } from '../test/setup.ts'

const realFetch = globalThis.fetch
const from = (ip: string) => ({ headers: { 'CF-Connecting-IP': ip } })

async function isLimitedWithin(attempts: number, request: (attempt: number) => Response | Promise<Response>) {
    for (let attempt = 0; attempt < attempts; attempt++) {
        if ((await request(attempt)).status === 429) return true
    }
    return false
}

beforeEach(() => {
    redis.entries.clear()
    cacheRedis.entries.clear()
    database.reset()
    database.query = async () => []
    // Search lists champions from Data Dragon; an empty list keeps that off the network.
    globalThis.fetch = (async (input: RequestInfo | URL) =>
        Response.json(String(input).endsWith('versions.json') ? ['1.1.1'] : { data: {} })) as typeof fetch
})
afterEach(() => {
    globalThis.fetch = realFetch
})

describe('GET /api/search', () => {
    // Regression: each distinct query is a cache miss by nature, each miss is five database
    // queries, and nothing bounded how many one client could cause.
    test('uncached searches are rate limited', async () => {
        expect(await isLimitedWithin(200, (attempt) => app.request(`/api/search?q=zz${attempt}`, from('198.51.100.20')))).toBe(true)
    })

    test('repeating a cached search is not', async () => {
        expect(await isLimitedWithin(200, () => app.request('/api/search?q=faker', from('198.51.100.21')))).toBe(false)
    })
})

describe('GET /api/leaderboard', () => {
    // Regression: every filter combination that missed the cache ran the full ranking query.
    test('uncached pages are rate limited', async () => {
        expect(await isLimitedWithin(200, (attempt) => app.request(`/api/leaderboard?page=${attempt + 1}`, from('198.51.100.22')))).toBe(
            true,
        )
    })

    test('repeating a cached page is not', async () => {
        expect(await isLimitedWithin(200, () => app.request('/api/leaderboard', from('198.51.100.23')))).toBe(false)
    })
})

describe('GET /api/champion-stats/popular', () => {
    const popular = (query = '') => app.request(`/api/champion-stats/popular${query}`)
    const cachedKeys = () => [...cacheRedis.entries.keys()].filter((key) => key.startsWith('champions:popular:'))

    // Regression: the key was the raw string, so 8, 08, 8.0 and 8.9 each ran the ~350 ms
    // aggregate, and so did every junk value.
    test('equivalent limits share one cache entry and one aggregate', async () => {
        await popular('?limit=8')
        const queries = database.queries

        for (const limit of ['08', '8.0', '8.9', ' 8']) await popular(`?limit=${encodeURIComponent(limit)}`)

        expect(database.queries).toBe(queries)
        expect(cachedKeys()).toEqual(['champions:popular:8'])
    })

    test('a missing or unreadable limit is the default', async () => {
        for (const query of ['', '?limit=abc', '?limit=Infinity', '?limit=1e999']) expect((await popular(query)).status).toBe(200)

        expect(cachedKeys()).toEqual(['champions:popular:8'])
    })

    test('out-of-range limits are clamped', async () => {
        for (const limit of ['9999', '30', '0', '-5', '1']) await popular(`?limit=${limit}`)

        expect(cachedKeys().sort()).toEqual(['champions:popular:1', 'champions:popular:30'])
    })
})
