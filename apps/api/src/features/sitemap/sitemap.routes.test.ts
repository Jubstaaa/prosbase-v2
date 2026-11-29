import type { SQL } from 'drizzle-orm'

import {
    afterAll,
    afterEach,
    beforeAll,
    beforeEach,
    describe,
    expect,
    jest,
    spyOn,
    test,
} from 'bun:test'
import { PgDialect } from 'drizzle-orm/pg-core'

import { clearChampionCache } from '../../domain/champions.ts'
import { app } from '../../index.ts'
import {
    answerByTable,
    argumentOf,
    database,
    queriedTable,
    type RecordedQuery,
    requestUrl,
    whereIncludes,
} from '../../test/setup.ts'
import { visiblePlayerCondition } from '../players/visibility.ts'
import { clearSitemapCache, resetSitemapState } from './sitemap.service.ts'

let fetchSpy: ReturnType<typeof spyOn<typeof globalThis, 'fetch'>>

beforeEach(() => {
    database.reset()
    database.query = () => Promise.resolve([])
    resetSitemapState()
    clearChampionCache()
    fetchSpy = spyOn(globalThis, 'fetch').mockResolvedValue(
        new Response('down', { status: 503 })
    )
})

afterEach(() => {
    fetchSpy.mockRestore()
})

describe('/api/sitemap.xml', () => {
    test('serves the index as XML that the edge may cache', async () => {
        const res = await app.request('/api/sitemap.xml')

        expect(res.status).toBe(200)
        expect(res.headers.get('content-type')).toStartWith('application/xml')
        expect(res.headers.get('cache-control')).toContain('public')
        expect(await res.text()).toContain('<sitemapindex')
    })

    test('serves a listed file', async () => {
        const res = await app.request('/api/sitemaps/static.xml')

        expect(res.status).toBe(200)
        expect(await res.text()).toContain('<urlset')
    })

    test('a name the sitemap can never produce is not found without building anything', async () => {
        const res = await app.request('/api/sitemaps/anything.xml')

        expect(res.status).toBe(404)
        expect(database.queries).toBe(0)
    })

    test('only players whose pages exist are listed', async () => {
        const seen: RecordedQuery[] = []
        database.query = query => {
            seen.push(query)
            return Promise.resolve([])
        }

        await app.request('/api/sitemap.xml')

        const playerQuery = seen.find(
            query => queriedTable(query) === 'players'
        )
        expect(playerQuery).toBeDefined()
        expect(whereIncludes(playerQuery!, visiblePlayerCondition())).toBe(true)
    })

    test('a file that is not rendered is not found', async () => {
        const res = await app.request('/api/sitemaps/players-9.xml')

        expect(res.status).toBe(404)
    })

    test('the files are built once and then served from memory', async () => {
        await app.request('/api/sitemap.xml')
        const afterFirst = database.queries
        await app.request('/api/sitemaps/static.xml')

        expect(afterFirst).toBeGreaterThan(0)
        expect(database.queries).toBe(afterFirst)
    })

    test('each sub page flag probes its own table by the outer player id', async () => {
        const seen: RecordedQuery[] = []
        database.query = query => {
            seen.push(query)
            return Promise.resolve([])
        }
        await app.request('/api/sitemap.xml')

        const select = argumentOf(
            seen.find(query => queriedTable(query) === 'players')!,
            'select'
        ) as Record<string, SQL>
        const render = (fragment: SQL) =>
            new PgDialect().sqlToQuery(fragment).sql
        expect(render(select.hasSummoners!)).toBe(
            'exists (select 1 from "summoners" where "summoners"."player_id" = "players"."id")'
        )
        expect(render(select.hasPentakills!)).toBe(
            'exists (select 1 from "player_pentakill_videos" where "player_pentakill_videos"."player_id" = "players"."id")'
        )
        expect(render(select.hasStats!)).toBe(
            'exists (select 1 from "scoreboard_players" where "scoreboard_players"."player_id" = "players"."id")'
        )
    })

    test('patches are listed through the index walk, not a GROUP BY over every match', async () => {
        const seen: RecordedQuery[] = []
        database.query = query => {
            seen.push(query)
            return Promise.resolve([])
        }
        await app.request('/api/sitemap.xml')

        const patches = seen.find(query => query.path[0] === 'execute')!
        expect(
            new PgDialect().sqlToQuery(argumentOf(patches, 'execute') as SQL)
                .sql
        ).toContain('WITH RECURSIVE')
    })

    test('rows become pages with the sub pages they have data for, dated by their last change', async () => {
        answerByTable({
            execute: () => [
                { last_seen: '2026-11-25T18:04:05.123Z', patch: '16.22' },
            ],
            leagues: () => [],
            players: () => [
                {
                    createdAt: new Date('2026-01-01T00:00:00Z'),
                    hasPentakills: false,
                    hasStats: true,
                    hasSummoners: true,
                    slug: 'faker',
                    updatedAt: null,
                },
            ],
            teams: () => [
                {
                    createdAt: new Date('2020-01-01T00:00:00Z'),
                    slug: 't1',
                    updatedAt: new Date('2026-02-02T00:00:00Z'),
                },
            ],
        })

        const players = await (
            await app.request('/api/sitemaps/players-0.xml')
        ).text()
        const teams = await (
            await app.request('/api/sitemaps/teams-0.xml')
        ).text()
        const patches = await (
            await app.request('/api/sitemaps/patches.xml')
        ).text()

        expect(players).toContain('/player/faker/stats</loc>')
        expect(players).toContain('/player/faker/probuilds</loc>')
        expect(players).not.toContain('/player/faker/pentakills')
        expect(players).toContain('<lastmod>2026-01-01T00:00:00.000Z</lastmod>')
        expect(teams).toContain('<lastmod>2026-02-02T00:00:00.000Z</lastmod>')
        expect(patches).toContain('<lastmod>2026-11-25T18:04:05.123Z</lastmod>')
    })

    test('a first build that fails is an error the edge does not keep', async () => {
        database.query = () => Promise.reject(new Error('db down'))

        const res = await app.request('/api/sitemap.xml')

        expect(res.status).toBe(500)
        expect(res.headers.get('cache-control') ?? '').not.toContain('public')
    })
})

describe('/api/sitemap.xml after a good build', () => {
    beforeAll(() => {
        jest.useFakeTimers()
        jest.advanceTimersByTime(1)
    })
    afterAll(() => {
        jest.useRealTimers()
    })

    test('a failed hourly rebuild keeps serving the last good copy without retrying on every request', async () => {
        const first = await (await app.request('/api/sitemap.xml')).text()
        database.query = () => Promise.reject(new Error('db down'))
        jest.advanceTimersByTime(60 * 60 * 1000 + 1)

        const res = await app.request('/api/sitemap.xml')
        expect(res.status).toBe(200)
        expect(res.headers.get('cache-control')).toContain('public')
        expect(await res.text()).toBe(first)

        for (let turn = 0; turn < 20; turn++) await Promise.resolve()
        const queriesAfterFailure = database.queries
        expect((await app.request('/api/sitemaps/static.xml')).status).toBe(200)
        expect(database.queries).toBe(queriesAfterFailure)
    })
})

describe('champion pages', () => {
    test('a Data Dragon outage keeps the champion pages of the last good build', async () => {
        fetchSpy.mockImplementation(((input: RequestInfo | URL) =>
            Promise.resolve(
                requestUrl(input).endsWith('/api/versions.json')
                    ? Response.json(['15.1.1'])
                    : Response.json({
                          data: {
                              Ahri: {
                                  id: 'Ahri',
                                  name: 'Ahri',
                                  title: 'the Nine-Tailed Fox',
                              },
                          },
                      })
            )) as unknown as typeof fetch)
        expect(
            await (await app.request('/api/sitemaps/champions.xml')).text()
        ).toContain('/champions/Ahri</loc>')

        fetchSpy.mockImplementation((() =>
            Promise.resolve(
                new Response('down', { status: 503 })
            )) as unknown as typeof fetch)
        clearChampionCache()
        clearSitemapCache()

        const res = await app.request('/api/sitemaps/champions.xml')
        expect(fetchSpy).toHaveBeenCalledTimes(3)
        expect(res.status).toBe(200)
        expect(await res.text()).toContain('/champions/Ahri</loc>')
    })
})
