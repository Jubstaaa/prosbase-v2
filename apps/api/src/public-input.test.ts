import { afterEach, beforeEach, describe, expect, test } from 'bun:test'

import { app } from './index.ts'
import {
    cacheRedis,
    database,
    redis,
    requestUrl,
    whereParams,
} from './test/setup.ts'

const realFetch = globalThis.fetch
const from = (ip: string) => ({ headers: { 'CF-Connecting-IP': ip } })

async function isLimitedWithin(
    attempts: number,
    request: (attempt: number) => Promise<Response> | Response
) {
    for (let attempt = 0; attempt < attempts; attempt++) {
        if ((await request(attempt)).status === 429) return true
    }
    return false
}

beforeEach(() => {
    redis.entries.clear()
    cacheRedis.entries.clear()
    database.reset()
    database.query = () => Promise.resolve([])

    globalThis.fetch = ((input: RequestInfo | URL) =>
        Promise.resolve(
            Response.json(
                requestUrl(input).endsWith('versions.json')
                    ? ['1.1.1']
                    : { data: {} }
            )
        )) as typeof fetch
})
afterEach(() => {
    globalThis.fetch = realFetch
})

describe('GET /api/search', () => {
    test('uncached searches are rate limited', async () => {
        expect(
            await isLimitedWithin(200, attempt =>
                app.request(`/api/search?q=zz${attempt}`, from('198.51.100.20'))
            )
        ).toBe(true)
    })

    test('repeating a cached search is not', async () => {
        expect(
            await isLimitedWithin(200, () =>
                app.request('/api/search?q=faker', from('198.51.100.21'))
            )
        ).toBe(false)
    })
})

describe('GET /api/leaderboard', () => {
    test('uncached pages are rate limited', async () => {
        expect(
            await isLimitedWithin(200, attempt =>
                app.request(
                    `/api/leaderboard?page=${attempt + 1}`,
                    from('198.51.100.22')
                )
            )
        ).toBe(true)
    })

    test('repeating a cached page is not', async () => {
        expect(
            await isLimitedWithin(200, () =>
                app.request('/api/leaderboard', from('198.51.100.23'))
            )
        ).toBe(false)
    })
})

describe('GET /api/champion-stats/popular', () => {
    const popular = (query = '') =>
        app.request(`/api/champion-stats/popular${query}`)
    const cachedKeys = () =>
        [...cacheRedis.entries.keys()].filter(key =>
            key.startsWith('champions:popular:')
        )

    test('equivalent limits share one cache entry and one aggregate', async () => {
        await popular('?limit=8')
        const queries = database.queries

        for (const limit of ['08', '8.0', '8.9', ' 8'])
            await popular(`?limit=${encodeURIComponent(limit)}`)

        expect(database.queries).toBe(queries)
        expect(cachedKeys()).toEqual(['champions:popular:8'])
    })

    test('a missing or unreadable limit is the default', async () => {
        for (const query of [
            '',
            '?limit=abc',
            '?limit=Infinity',
            '?limit=1e999',
        ])
            expect((await popular(query)).status).toBe(200)

        expect(cachedKeys()).toEqual(['champions:popular:8'])
    })

    test('out-of-range limits are clamped', async () => {
        for (const limit of ['9999', '30', '0', '-5', '1'])
            await popular(`?limit=${limit}`)

        expect(cachedKeys().sort()).toEqual([
            'champions:popular:1',
            'champions:popular:30',
        ])
    })
})

describe('malformed query params', () => {
    function boundPaging() {
        const bound: unknown[] = []
        database.query = query => {
            for (const call of query.calls)
                if (call.method === 'limit' || call.method === 'offset')
                    bound.push(...call.args)
            return Promise.resolve([])
        }
        return bound
    }

    const urls = [
        '/api/probuilds?championId=abc&limit=1.5&patch=all',
        '/api/probuilds?championId=1.5&limit=-3&cursor=1.5_2&patch=all',
        '/api/players?limit=1.5&cursor=abc_1&women=maybe',
        '/api/players?limit=abc',
        '/api/leaderboard?page=abc&limit=1e999&league=1,abc,2.5&team=x&hasTeam=maybe&women=1',
        '/api/streams?page=-1&limit=1.5',
        '/api/pentakills?page=2.5&limit=abc',
        '/api/pentakills/videos?page=abc&limit=0',
        '/api/ghosts?page=x&limit=x',
        '/api/leagues?page=0&limit=-1',
        '/api/teams?page=1e300&limit=Infinity',
        '/api/search?q=faker&q=other',
        '/api/meta?path=a&path=b',
    ]

    for (const url of urls) {
        test(`${url} answers with defaults, never a 500`, async () => {
            const bound = boundPaging()

            const res = await app.request(url, from('198.51.100.40'))

            expect(res.status).toBeLessThan(500)
            for (const value of bound)
                expect(Number.isSafeInteger(value)).toBe(true)
        })
    }

    test('a non-numeric championId is ignored rather than compared with NaN', async () => {
        const params: unknown[] = []
        database.query = query => {
            params.push(...whereParams(query))
            return Promise.resolve([])
        }

        expect(
            (await app.request('/api/probuilds?championId=abc&patch=all'))
                .status
        ).toBe(200)
        expect(params.some(value => Number.isNaN(value))).toBe(false)
    })
})

describe('repeated query params and the cache', () => {
    function answerWithLimitRows() {
        database.query = query => {
            const limit = query.calls.find(call => call.method === 'limit')
                ?.args[0]
            return Promise.resolve(
                typeof limit === 'number'
                    ? Array.from({ length: limit }, (_, i) => ({
                          championId: i + 1,
                          picks: 1,
                          share: 1,
                      }))
                    : []
            )
        }
    }

    async function bodyFor(url: string) {
        return (await app.request(url, from('198.51.100.41'))).text()
    }

    test('a repeated param cannot store another response under a clean request’s key', async () => {
        const pairs = [
            [
                '/api/champion-stats/popular?limit=5&limit=abc',
                '/api/champion-stats/popular?limit=5',
            ],
            [
                '/api/champion-stats/popular?limit=abc&limit=5',
                '/api/champion-stats/popular?limit=abc',
            ],
        ]

        for (const [repeated, clean] of pairs) {
            answerWithLimitRows()
            cacheRedis.entries.clear()
            await bodyFor(repeated!)
            const served = await bodyFor(clean!)

            cacheRedis.entries.clear()
            expect(served).toBe(await bodyFor(clean!))
        }
    })

    test('a repeated search reads its first value, as its cache key does', async () => {
        await bodyFor('/api/search?q=faker&q=x')

        expect(database.queries).toBeGreaterThan(0)
        expect([...cacheRedis.entries.keys()]).toContain('search:faker')
    })
})

describe('malformed path params', () => {
    const cases = [
        ['/api/esports/matches/abc', 'Invalid match id'],
        ['/api/esports/games/12/timeline', 'Invalid game id'],
        ['/api/esports/tournaments/1;drop/standings', 'Invalid tournament id'],
    ] as const

    for (const [url, error] of cases) {
        test(`${url} is a 400`, async () => {
            const res = await app.request(url)

            expect(res.status).toBe(400)
            expect(await res.json()).toEqual({ error })
        })
    }
})
