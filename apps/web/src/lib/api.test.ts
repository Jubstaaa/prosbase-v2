import type { PlayerListFilters } from '@prosbase/shared/player'

import { afterEach, describe, expect, test, vi } from 'vitest'

import { adminApi } from './admin-api.ts'
import { ApiError, getErrorMessage, toQueryString } from './api-core.ts'
import { api } from './api.ts'

const realFetch = globalThis.fetch

function mockFetch(response: Response) {
    const fetchMock = vi.fn((_url: string, _init?: RequestInit) =>
        Promise.resolve(response)
    )
    globalThis.fetch = fetchMock as unknown as typeof fetch
    return fetchMock
}

function sentJson(fetchMock: ReturnType<typeof mockFetch>): unknown {
    const body = fetchMock.mock.calls[0]?.[1]?.body
    if (typeof body !== 'string')
        throw new TypeError('Expected a JSON string body')
    return JSON.parse(body)
}

afterEach(() => {
    globalThis.fetch = realFetch
})

describe('toQueryString', () => {
    test('returns an empty string without params', () => {
        expect(toQueryString()).toBe('')
        expect(toQueryString({})).toBe('')
    })

    test('skips empty values and keeps falsy ones that carry meaning', () => {
        expect(
            toQueryString({ a: undefined, b: null, c: '', d: 0, e: false })
        ).toBe('d=0&e=false')
    })

    test('joins arrays and drops empty ones', () => {
        expect(toQueryString({ regions: [], roles: ['top', 'mid'] })).toBe(
            'roles=top%2Cmid'
        )
    })

    test('encodes values', () => {
        expect(toQueryString({ search: 'Hide on bush#KR1' })).toBe(
            'search=Hide+on+bush%23KR1'
        )
    })
})

describe('reading API responses', () => {
    test('returns the parsed body on success', async () => {
        const fetchMock = mockFetch(Response.json({ id: 1 }))

        expect(await api.player('faker')).toEqual({ id: 1 } as never)
        expect(fetchMock.mock.calls[0]?.[0]).toMatch(/\/players\/faker$/)
    })

    test('throws the API error message and status on a non-2xx response', async () => {
        mockFetch(Response.json({ error: 'Player not found' }, { status: 404 }))

        const error = (await api
            .player('nobody')
            .catch((caught: unknown) => caught)) as ApiError

        expect(error).toBeInstanceOf(ApiError)
        expect(error.message).toBe('Player not found')
        expect(error.status).toBe(404)
    })

    test('tolerates a non-JSON error body', async () => {
        mockFetch(new Response('<html>Bad Gateway</html>', { status: 502 }))

        const error = (await api
            .players({})
            .catch((caught: unknown) => caught)) as ApiError

        expect(error).toBeInstanceOf(ApiError)
        expect(error.message).toBe('Request failed with status 502')
        expect(error.status).toBe(502)
    })

    test('rejects a success response whose body is not JSON instead of returning null', async () => {
        mockFetch(new Response('<!doctype html><html></html>', { status: 200 }))

        const error = (await api
            .players({})
            .catch((caught: unknown) => caught)) as ApiError

        expect(error).toBeInstanceOf(ApiError)
        expect(error.message).toBe(
            'The server sent a response that could not be read'
        )
        expect(error.status).toBe(200)
        expect(error.cause).toBeInstanceOf(SyntaxError)
    })
})

describe('adminApi', () => {
    test('login sends the authenticator code when one is given', async () => {
        const fetchMock = mockFetch(Response.json({ success: true }))

        await adminApi.login('secret', '123456')

        expect(sentJson(fetchMock)).toEqual({
            code: '123456',
            password: 'secret',
        })
    })

    test('login leaves the code out when the form asked for none', async () => {
        const fetchMock = mockFetch(Response.json({ success: true }))

        await adminApi.login('secret')

        expect(sentJson(fetchMock)).toEqual({ password: 'secret' })
    })

    test('me maps 401 to an unauthenticated session', async () => {
        mockFetch(Response.json({ error: 'Unauthorized' }, { status: 401 }))

        expect(await adminApi.me()).toEqual({
            authenticated: false,
            codeRequired: undefined,
        })
    })

    test('me still throws on other failures', async () => {
        mockFetch(Response.json({ error: 'Boom' }, { status: 500 }))

        await expect(adminApi.me()).rejects.toBeInstanceOf(ApiError)
    })

    test('sends JSON bodies with credentials', async () => {
        const fetchMock = mockFetch(Response.json({ success: true }))

        await adminApi.assignPlayer('abc', 7)

        const init = fetchMock.mock.calls[0]?.[1]
        expect(init?.method).toBe('PATCH')
        expect(init?.credentials).toBe('include')
        expect(init?.body).toBe(JSON.stringify({ playerId: 7 }))
    })

    test('uploads a player image as a multipart form with credentials', async () => {
        const fetchMock = mockFetch(
            Response.json({ url: 'https://cdn/faker.webp' }, { status: 201 })
        )
        const file = new File(['img'], 'faker.png', { type: 'image/png' })

        expect(await adminApi.uploadPlayerImage(file)).toEqual({
            url: 'https://cdn/faker.webp',
        } as never)

        const [url, init] = fetchMock.mock.calls[0] ?? []
        expect(url).toMatch(/\/admin\/player-images$/)
        expect(init?.method).toBe('POST')
        expect(init?.credentials).toBe('include')
        expect(init?.body).toBeInstanceOf(FormData)
        expect((init?.body as FormData).get('file')).toBeInstanceOf(File)
    })

    test('asks for the session past any cache', async () => {
        const fetchMock = mockFetch(
            Response.json({ authenticated: true, codeRequired: false })
        )

        await adminApi.me()

        expect(fetchMock.mock.calls[0]?.[1]?.cache).toBe('no-store')
        expect(fetchMock.mock.calls[0]?.[1]?.credentials).toBe('include')
    })
})

describe('api (typed client)', () => {
    const calls: [string, () => Promise<unknown>, string][] = [
        [
            'players',
            () =>
                api.players({
                    limit: 5,
                    role: undefined,
                    search: 'faker',
                    women: true,
                } as unknown as PlayerListFilters),
            '/api/players?limit=5&search=faker&women=true',
        ],
        ['player', () => api.player('faker'), '/api/players/faker'],
        [
            'playerOverview',
            () => api.playerOverview('faker'),
            '/api/players/faker/overview',
        ],
        [
            'playerPentakills',
            () => api.playerPentakills('faker'),
            '/api/players/faker/pentakills',
        ],
        [
            'playerRecords',
            () => api.playerRecords('faker'),
            '/api/players/faker/records',
        ],
        [
            'playerStats',
            () => api.playerStats('faker'),
            '/api/players/faker/stats',
        ],
        [
            'leaderboard',
            () =>
                api.leaderboard({
                    page: 2,
                    region: ['EUW', 'KR'],
                    role: [],
                    search: '',
                    women: false,
                }),
            '/api/leaderboard?page=2&region=EUW%2CKR&women=false',
        ],
        ['streams', () => api.streams(), '/api/streams'],
        [
            'search',
            () => api.search('hide on bush'),
            '/api/search?q=hide+on+bush',
        ],
        [
            'popularChampions',
            () => api.popularChampions(8),
            '/api/champion-stats/popular?limit=8',
        ],
        [
            'probuilds',
            () => api.probuilds({ championId: '157', limit: 20, patch: 'all' }),
            '/api/probuilds?championId=157&limit=20&patch=all',
        ],
        [
            'probuildDetail',
            () => api.probuildDetail('EUW1_123'),
            '/api/probuilds/EUW1_123',
        ],
        [
            'probuildPatches',
            () => api.probuildPatches(),
            '/api/probuilds/patches',
        ],
        [
            'getMeta',
            () => api.getMeta('/players/faker'),
            '/api/meta?path=%2Fplayers%2Ffaker',
        ],
    ]

    test.each(calls)(
        '%s requests the API route with its query',
        async (_name, run, expected) => {
            const fetchMock = mockFetch(Response.json({}))

            await run()

            expect(
                String(fetchMock.mock.calls[0]?.[0]).endsWith(expected)
            ).toBe(true)
            expect(fetchMock.mock.calls[0]?.[1]?.method).toBe('GET')
        }
    )

    test('returns the parsed body on success', async () => {
        mockFetch(Response.json(['26.15', '26.14']))

        expect(await api.probuildPatches()).toEqual(['26.15', '26.14'])
    })

    test('throws the API error message and status on a non-2xx response', async () => {
        mockFetch(Response.json({ error: 'Player not found' }, { status: 404 }))

        const error = await api
            .player('nobody')
            .catch((caught: unknown) => caught)

        expect(error).toBeInstanceOf(ApiError)
        expect(error).toMatchObject({
            message: 'Player not found',
            status: 404,
        })
    })

    test('tolerates a non-JSON error body', async () => {
        mockFetch(new Response('<html>Bad Gateway</html>', { status: 502 }))

        const error = await api
            .leaderboard({})
            .catch((caught: unknown) => caught)

        expect(error).toBeInstanceOf(ApiError)
        expect(error).toMatchObject({
            message: 'Request failed with status 502',
        })
    })
})

describe('path parameters', () => {
    const routes: [
        string,
        (value: string) => Promise<unknown>,
        string,
        string,
    ][] = [
        ['player', v => api.player(v), '/api/players/', ''],
        [
            'playerOverview',
            v => api.playerOverview(v),
            '/api/players/',
            '/overview',
        ],
        [
            'playerPentakills',
            v => api.playerPentakills(v),
            '/api/players/',
            '/pentakills',
        ],
        [
            'playerRecords',
            v => api.playerRecords(v),
            '/api/players/',
            '/records',
        ],
        ['playerStats', v => api.playerStats(v), '/api/players/', '/stats'],
        ['probuildDetail', v => api.probuildDetail(v), '/api/probuilds/', ''],
        ['league', v => api.league(v), '/api/leagues/', ''],
        ['team', v => api.team(v), '/api/teams/', ''],
        ['playerLiveGame', v => api.playerLiveGame(v), '/api/live/player/', ''],
        ['esportsMatch', v => api.esportsMatch(v), '/api/esports/matches/', ''],
        [
            'esportsTimeline',
            v => api.esportsTimeline(v),
            '/api/esports/games/',
            '/timeline',
        ],
        [
            'esportsStandings',
            v => api.esportsStandings(v),
            '/api/esports/tournaments/',
            '/standings',
        ],
        [
            'assignPlayer',
            v => adminApi.assignPlayer(v, 1),
            '/api/admin/summoners/',
            '',
        ],
        [
            'deleteSummoner',
            v => adminApi.deleteSummoner(v),
            '/api/admin/summoners/',
            '',
        ],
    ]

    const hostile = ['../admin/summoners', 'a/b', 'x?export=1', 'x#y', '%2e%2e']

    const cases = routes.flatMap(([name, run, prefix, suffix]) =>
        hostile.map(value => [name, value, run, prefix, suffix] as const)
    )

    test.each(cases)(
        '%s keeps %p inside its own path segment',
        async (_name, value, run, prefix, suffix) => {
            const fetchMock = mockFetch(Response.json({}))

            await run(value)

            const url = new URL(fetchMock.mock.calls[0]?.[0] ?? '')
            expect(url.search).toBe('')
            expect(url.pathname.startsWith(prefix)).toBe(true)
            expect(url.pathname.endsWith(suffix)).toBe(true)

            const segment = url.pathname.slice(
                prefix.length,
                url.pathname.length - suffix.length
            )
            expect(segment).not.toContain('/')
            expect(decodeURIComponent(segment)).toBe(value)
        }
    )

    const unroutable = routes.flatMap(([name, run]) =>
        ['..', '.', ''].map(value => [name, value, run] as const)
    )

    test.each(unroutable)(
        '%s answers %p as not found without a request',
        async (_name, value, run) => {
            const fetchMock = mockFetch(Response.json({}))

            const error = await (async () => run(value))().catch(
                (caught: unknown) => caught
            )

            expect(error).toBeInstanceOf(ApiError)
            expect((error as ApiError).status).toBe(404)
            expect(fetchMock).not.toHaveBeenCalled()
        }
    )

    test('liveGame encodes the region along with the Riot ID', async () => {
        const fetchMock = mockFetch(Response.json({}))

        await api.liveGame('EUW&search=x', 'Hide on bush', 'KR#1')

        const url = new URL(fetchMock.mock.calls[0]?.[0] ?? '')
        expect(url.pathname).toBe('/api/live/check')
        expect(Object.fromEntries(url.searchParams)).toEqual({
            gameName: 'Hide on bush',
            region: 'EUW&search=x',
            tagLine: 'KR#1',
        })
    })
})

describe('getErrorMessage', () => {
    test('prefers the API message and falls back otherwise', () => {
        expect(getErrorMessage(new ApiError('Slug taken', 409), 'Failed')).toBe(
            'Slug taken'
        )
        expect(
            getErrorMessage(
                new TypeError('Failed to fetch'),
                'Connection error'
            )
        ).toBe('Connection error')
    })
})
