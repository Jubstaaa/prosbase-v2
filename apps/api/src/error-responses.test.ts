import { ESPORTS_KEYS } from '@prosbase/lolesports'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'

import { app } from './index.ts'
import { createLogger } from './logger.ts'
import { createAdminToken } from './middleware/auth.ts'
import {
    answerByTable,
    cacheRedis,
    database,
    type LogSpy,
    redis,
    requestUrl,
} from './test/setup.ts'

const quietLogs = ['api-error', 'admin', 'live'].map(name => createLogger(name))
let spies: LogSpy[] = []

const realFetch = globalThis.fetch

beforeEach(() => {
    database.reset()
    redis.entries.clear()
    cacheRedis.entries.clear()
    spies = quietLogs.flatMap(log => [
        vi.spyOn(log, 'error'),
        vi.spyOn(log, 'warn'),
    ])
})

function handlerLines() {
    const [error, warn] = spies
    return { error: error!.mock.calls.length, warn: warn!.mock.calls.length }
}
afterEach(() => {
    globalThis.fetch = realFetch
    for (const spy of spies) spy.mockRestore()
})

async function asAdmin(path: string, init: RequestInit = {}) {
    const headers = new Headers(init.headers)
    headers.set('Authorization', `Bearer ${await createAdminToken()}`)
    headers.set('Content-Type', 'application/json')
    return app.request(`/api/admin${path}`, { ...init, headers })
}

function json(status: number, body: string) {
    return { body, contentType: 'application/json', status }
}

async function snapshot(res: Response) {
    return {
        body: await res.text(),
        contentType: res.headers.get('Content-Type'),
        status: res.status,
    }
}

const riotFindsAGame = ((input: RequestInfo | URL) =>
    Promise.resolve(
        requestUrl(input).includes('/spectator/')
            ? Response.json({
                  bannedChampions: [],
                  gameId: 1,
                  gameLength: 600,
                  gameQueueConfigId: 420,
                  gameStartTime: 1,
                  observers: { encryptionKey: 'key' },
                  participants: [
                      {
                          championId: 7,
                          puuid: 'p',
                          spell1Id: 4,
                          spell2Id: 14,
                          teamId: 100,
                      },
                  ],
                  platformId: 'KR',
              })
            : Response.json({ gameName: 'Faker', puuid: 'p', tagLine: 'KR1' })
    )) as unknown as typeof fetch

function emptyDatabase() {
    database.query = query =>
        Promise.resolve(query.path.at(-1) === 'findFirst' ? undefined : [])
}

function failingDatabase() {
    database.query = () => Promise.reject(new Error('connection refused'))
}

describe('not found', () => {
    beforeEach(emptyDatabase)

    test.each([
        ['/api/players/nobody', '{"error":"Player not found"}'],
        ['/api/players/nobody/overview', '{"error":"Player not found"}'],
        ['/api/players/nobody/records', '{"error":"Player not found"}'],
        ['/api/players/nobody/pentakills', '{"error":"Player not found"}'],
        ['/api/players/nobody/stats', '{"error":"Player not found"}'],
        ['/api/teams/nobody', '{"error":"Team not found"}'],
        ['/api/leagues/nobody', '{"error":"League not found"}'],
        ['/api/probuilds/EUW1_1', '{"error":"Not found"}'],
    ])('%s', async (path, body) => {
        expect(await snapshot(await app.request(path))).toEqual(json(404, body))
    })

    test('an unknown esports match keeps its short edge cache', async () => {
        await redis.set(ESPORTS_KEYS.match('123456'), 'none')

        const res = await app.request('/api/esports/matches/123456')

        expect(await snapshot(res)).toEqual(
            json(404, '{"error":"Match not found"}')
        )
        expect(res.headers.get('Cache-Control')).toBe(
            'public, max-age=60, s-maxage=300'
        )
    })

    test.each([
        ['PATCH', '/summoners/p', { playerId: 1 }, 'Summoner not found'],
        [
            'PATCH',
            '/manual-players/-1',
            { rosterName: 'Remix' },
            'Manual player not found',
        ],
        ['DELETE', '/manual-players/-1', undefined, 'Manual player not found'],
        [
            'PATCH',
            '/players/1/women-league',
            { womenLeague: true },
            'Player not found',
        ],
        [
            'POST',
            '/manual-players/-1/merge',
            { targetPlayerId: 2 },
            'Manual player not found',
        ],
        [
            'PATCH',
            '/pentakill-videos/1',
            { championId: 1, playerId: 1, url: 'https://youtu.be/x' },
            'Pentakill video not found',
        ],
        ['PATCH', '/seasons/1', { name: 'S1', order: 1 }, 'Season not found'],
        [
            'PATCH',
            '/splits/1',
            { name: 'Split 1', order: 1 },
            'Split not found',
        ],
        [
            'PATCH',
            '/split-region-windows/1',
            { endsAt: null },
            'Window not found',
        ],
        [
            'PATCH',
            '/profile-requests/1',
            { status: 'done' },
            'Profile request not found',
        ],
    ] as const)('admin %s %s', async (method, path, body, error) => {
        const res = await asAdmin(path, {
            body: body === undefined ? null : JSON.stringify(body),
            method,
        })

        expect(await snapshot(res)).toEqual(
            json(404, JSON.stringify({ error }))
        )
        expect(res.headers.get('Cache-Control')).toBe(
            'no-store, no-cache, must-revalidate, private'
        )
    })

    test('a merge into a player that is not a fandom player', async () => {
        answerByTable({
            players: query =>
                query.path[0] === 'query' && database.queries === 1
                    ? { id: 1, slug: 'remix' }
                    : undefined,
        })

        const res = await asAdmin('/manual-players/-1/merge', {
            body: JSON.stringify({ targetPlayerId: 2 }),
            method: 'POST',
        })

        expect(await snapshot(res)).toEqual(
            json(404, '{"error":"Target fandom player not found"}')
        )
    })
})

describe('conflicts', () => {
    const EXISTING = {
        gameName: 'Faker',
        id: 'p',
        player: { rosterName: 'Faker', slug: 'faker' },
        region: 'KR',
        tagLine: 'KR1',
    }
    const MESSAGE =
        'Faker#KR1 (KR) is already added and assigned to Faker (/player/faker)'

    test('adding a summoner that exists names it and returns it', async () => {
        database.query = () => Promise.resolve(EXISTING)

        const res = await asAdmin('/summoners', {
            body: JSON.stringify({
                gameName: 'Faker',
                puuid: 'p',
                region: 'KR',
                tagLine: 'KR1',
            }),
            method: 'POST',
        })

        expect(await snapshot(res)).toEqual(
            json(409, JSON.stringify({ error: MESSAGE, summoner: EXISTING }))
        )
    })

    test('looking up a Riot account that is already added', async () => {
        globalThis.fetch = (() =>
            Promise.resolve(
                Response.json({ gameName: 'Faker', puuid: 'p', tagLine: 'KR1' })
            )) as unknown as typeof fetch
        database.query = () => Promise.resolve(EXISTING)

        const res = await asAdmin('/summoners/fetch', {
            body: JSON.stringify({
                gameName: 'Faker',
                region: 'KR',
                tagLine: 'KR1',
            }),
            method: 'POST',
        })

        expect(await snapshot(res)).toEqual(
            json(409, JSON.stringify({ error: MESSAGE }))
        )
    })

    test('deleting a summoner other rows still reference', async () => {
        database.query = () =>
            Promise.reject(
                new Error('Failed query', {
                    cause: Object.assign(new Error('violates foreign key'), {
                        code: '23503',
                    }),
                })
            )

        const res = await asAdmin('/summoners/p', { method: 'DELETE' })

        expect(await snapshot(res)).toEqual(
            json(
                409,
                '{"error":"This summoner is still referenced by other records and cannot be deleted yet"}'
            )
        )
    })
})

describe('upstream failures', () => {
    const riot = (status: number) =>
        (() =>
            Promise.resolve(
                Response.json({ status: { status_code: status } }, { status })
            )) as unknown as typeof fetch

    test('a Riot account that does not exist', async () => {
        globalThis.fetch = riot(404)

        const res = await asAdmin('/summoners/fetch', {
            body: JSON.stringify({
                gameName: 'Nobody',
                region: 'KR',
                tagLine: 'KR1',
            }),
            method: 'POST',
        })

        expect(await snapshot(res)).toEqual(
            json(404, '{"error":"No Riot account named Nobody#KR1"}')
        )
    })

    test('Riot failing a summoner lookup', async () => {
        globalThis.fetch = riot(403)

        const res = await asAdmin('/summoners/fetch', {
            body: JSON.stringify({
                gameName: 'Faker',
                region: 'KR',
                tagLine: 'KR1',
            }),
            method: 'POST',
        })

        expect(await snapshot(res)).toEqual(
            json(502, '{"error":"Riot API error, try again"}')
        )
    })

    test('an unknown Riot ID on the live check', async () => {
        globalThis.fetch = riot(404)

        const res = await app.request(
            '/api/live/check?gameName=Nobody&tagLine=KR1&region=KR'
        )

        expect(await snapshot(res)).toEqual(
            json(404, '{"error":"Summoner not found"}')
        )
    })

    test('the live check failing on our side', async () => {
        globalThis.fetch = riotFindsAGame
        failingDatabase()

        const res = await app.request(
            '/api/live/check?gameName=Faker&tagLine=KR1&region=KR'
        )

        expect(await snapshot(res)).toEqual(
            json(500, '{"error":"Failed to check live game"}')
        )
    })

    test('the desktop status check failing', async () => {
        globalThis.fetch = riot(500)

        const res = await app.request(
            '/api/live/status?gameName=Faker&tagLine=KR1&region=KR',
            {
                headers: {
                    Authorization: `Bearer ${await createAdminToken()}`,
                },
            }
        )

        expect(await snapshot(res)).toEqual(
            json(502, '{"error":"Failed to check game status"}')
        )
    })

    test('no esports schedule yet', async () => {
        const res = await app.request('/api/esports/schedule')

        expect(await snapshot(res)).toEqual(
            json(503, '{"error":"Esports schedule is not available yet"}')
        )
        expect(res.headers.get('Cache-Control')).toBe('no-store')
    })

    test.each([
        ['/pentakills', '{"error":"Failed to fetch pentakills"}'],
        ['/pentakill-videos', '{"error":"Failed to fetch pentakill videos"}'],
    ])('admin list %s failing', async (path, body) => {
        failingDatabase()

        expect(await snapshot(await asAdmin(path))).toEqual(json(500, body))
    })

    test('anything else is a bare 500', async () => {
        failingDatabase()

        expect(await snapshot(await app.request('/api/leagues'))).toEqual(
            json(500, '{"error":"Internal server error"}')
        )
    })
})

describe('rejected requests', () => {
    test('no admin token', async () => {
        expect(await snapshot(await app.request('/api/admin/seasons'))).toEqual(
            json(401, '{"error":"Unauthorized"}')
        )
    })

    test('an admin token that does not verify', async () => {
        const res = await app.request('/api/admin/seasons', {
            headers: { Authorization: 'Bearer nope' },
        })

        expect(await snapshot(res)).toEqual(
            json(401, '{"error":"Invalid or expired token"}')
        )
    })

    test('a wrong overlay key', async () => {
        expect(
            await snapshot(await app.request('/api/overlay/state?key=wrong'))
        ).toEqual(json(401, '{"error":"Invalid overlay key"}'))
    })

    test('a body that fails its schema names the field', async () => {
        const res = await asAdmin('/seasons', {
            body: JSON.stringify({ name: 'S1' }),
            method: 'POST',
        })

        expect(await snapshot(res)).toEqual(
            json(
                400,
                '{"error":"order: Invalid input: expected number, received undefined"}'
            )
        )
    })

    test('a profile request that fails its schema', async () => {
        const res = await app.request('/api/profile-requests', {
            body: JSON.stringify({}),
            headers: { 'Content-Type': 'application/json' },
            method: 'POST',
        })

        expect(await snapshot(res)).toEqual(
            json(400, '{"error":"Please check the form fields and try again."}')
        )
    })

    test('a player image upload while object storage is not configured', async () => {
        const res = await app.request('/api/admin/player-images', {
            body: new FormData(),
            headers: { Authorization: `Bearer ${await createAdminToken()}` },
            method: 'POST',
        })

        expect(await snapshot(res)).toEqual(
            json(500, '{"error":"Object storage is not configured"}')
        )
    })
})

describe('logging', () => {
    test.each([
        ['no esports schedule yet', () => app.request('/api/esports/schedule')],
        [
            'object storage not configured',
            async () =>
                app.request('/api/admin/player-images', {
                    body: new FormData(),
                    headers: {
                        Authorization: `Bearer ${await createAdminToken()}`,
                    },
                    method: 'POST',
                }),
        ],
    ])('%s is not logged', async (_name, request) => {
        await request()

        expect(handlerLines()).toEqual({ error: 0, warn: 0 })
    })

    test.each([
        ['/api/admin/pentakills', 'Listing pentakills failed', {}],
        ['/api/admin/pentakill-videos', 'Listing pentakill videos failed', {}],
        [
            '/api/live/check?gameName=Faker&tagLine=KR1&region=kr',
            'Check failed',
            { gameName: 'Faker', region: 'KR', tagLine: 'KR1' },
        ],
        [
            '/api/live/status?gameName=Faker&tagLine=KR1&region=kr',
            'Status check failed',
            { gameName: 'Faker', region: 'KR', tagLine: 'KR1' },
        ],
    ])(
        'a failure of %s is logged as an error with what it was doing',
        async (path, message, context) => {
            failingDatabase()
            globalThis.fetch = riotFindsAGame

            await app.request(path, {
                headers: {
                    Authorization: `Bearer ${await createAdminToken()}`,
                },
            })

            expect(handlerLines()).toEqual({ error: 1, warn: 0 })
            expect(spies[0]!.mock.calls[0]).toEqual([
                expect.objectContaining(context),
                message,
            ])
        }
    )

    test('a failed summoner lookup is logged with the Riot ID', async () => {
        globalThis.fetch = (() =>
            Promise.resolve(
                Response.json({}, { status: 500 })
            )) as unknown as typeof fetch

        await asAdmin('/summoners/fetch', {
            body: JSON.stringify({
                gameName: 'Faker',
                region: 'KR',
                tagLine: 'KR1',
            }),
            method: 'POST',
        })

        expect(spies[0]!.mock.calls[0]).toEqual([
            expect.objectContaining({
                gameName: 'Faker',
                region: 'KR',
                tagLine: 'KR1',
            }),
            'Fetch summoner failed',
        ])
    })
})

describe('Riot not answering on the live routes', () => {
    const timedOut = (() =>
        Promise.reject(
            new DOMException('The operation was timed out.', 'TimeoutError')
        )) as unknown as typeof fetch
    const RIOT_DOWN = '{"error":"Riot did not answer, try again"}'

    beforeEach(() => {
        globalThis.fetch = timedOut
    })

    test("a player's live game is a 502 logged at warn with the account", async () => {
        answerByTable({
            players: () => [{ id: 1 }],
            summoners: () => [{ puuid: 'p', region: 'KR' }],
        })

        const res = await app.request('/api/live/player/faker')

        expect(await snapshot(res)).toEqual(json(502, RIOT_DOWN))
        expect(handlerLines()).toEqual({ error: 0, warn: 1 })
        expect(spies[1]!.mock.calls[0]![0]).toMatchObject({
            puuid: 'p',
            region: 'KR',
        })
    })

    test('the live check is a 502 logged at warn with the Riot ID', async () => {
        const res = await app.request(
            '/api/live/check?gameName=Faker&tagLine=KR1&region=kr'
        )

        expect(await snapshot(res)).toEqual(json(502, RIOT_DOWN))
        expect(handlerLines()).toEqual({ error: 0, warn: 1 })
        expect(spies[1]!.mock.calls[0]![0]).toMatchObject({
            gameName: 'Faker',
            region: 'KR',
            tagLine: 'KR1',
        })
    })

    test('the desktop status check keeps its 502 and logs at warn', async () => {
        const res = await app.request(
            '/api/live/status?gameName=Faker&tagLine=KR1&region=kr',
            {
                headers: {
                    Authorization: `Bearer ${await createAdminToken()}`,
                },
            }
        )

        expect(await snapshot(res)).toEqual(
            json(502, '{"error":"Failed to check game status"}')
        )
        expect(handlerLines()).toEqual({ error: 0, warn: 1 })
    })
})
