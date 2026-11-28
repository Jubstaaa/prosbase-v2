import {
    afterEach,
    beforeEach,
    describe,
    expect,
    jest,
    spyOn,
    test,
} from 'bun:test'

import { app } from '../../index.ts'
import { createLogger } from '../../logger.ts'
import { createAdminToken } from '../../middleware/auth.ts'
import {
    answerByTable,
    cacheRedis,
    database,
    type LogSpy,
    requestUrl,
} from '../../test/setup.ts'

const log = createLogger('api-error')
let errorLog: LogSpy
let warnLog: LogSpy

const RANKED_GAME = {
    bannedChampions: [],
    gameId: 1,
    gameLength: 600,
    gameQueueConfigId: 420,
    gameStartTime: 1,
    observers: { encryptionKey: 'key' },
    participants: [
        { championId: 7, puuid: 'p', spell1Id: 4, spell2Id: 14, teamId: 100 },
    ],
    platformId: 'KR',
}
const account = () =>
    Response.json({ gameName: 'Hide on bush', puuid: 'p', tagLine: 'KR1' })
const riotError =
    (status: number, statusText = '') =>
    () =>
        Response.json(
            { status: { status_code: status } },
            { status, statusText }
        )

const realFetch = globalThis.fetch
let riotRequests: string[] = []

async function get(path: string, authenticated = true) {
    const headers: Record<string, string> = authenticated
        ? { Authorization: `Bearer ${await createAdminToken()}` }
        : {}
    return app.request(path, { headers })
}

function riotAnswers(answers: {
    account: () => Response
    spectator?: () => Response
}) {
    globalThis.fetch = ((input: RequestInfo | URL) => {
        const url = requestUrl(input)
        riotRequests.push(url)
        if (url.includes('/riot/account/'))
            return Promise.resolve(answers.account())
        if (url.includes('/spectator/') && answers.spectator)
            return Promise.resolve(answers.spectator())
        return Promise.reject(new Error(`Unexpected request to ${url}`))
    }) as typeof fetch
}

const status = () =>
    get('/api/live/status?gameName=Hide%20on%20bush&tagLine=KR1&region=KR')

beforeEach(() => {
    riotRequests = []
    cacheRedis.entries.clear()
    database.reset()
    database.query = () => Promise.resolve([])
    errorLog = spyOn(log, 'error')
    warnLog = spyOn(log, 'warn')
})
afterEach(() => {
    globalThis.fetch = realFetch
    errorLog.mockRestore()
    warnLog.mockRestore()
})

describe('GET /api/live/status', () => {
    test('needs an admin token', async () => {
        expect(
            (
                await get(
                    '/api/live/status?gameName=Hide&tagLine=KR1&region=KR',
                    false
                )
            ).status
        ).toBe(401)
    })

    test('a player in a ranked game is active', async () => {
        riotAnswers({ account, spectator: () => Response.json(RANKED_GAME) })

        const res = await status()

        expect(res.status).toBe(200)
        expect(await res.json()).toEqual({ active: true, gameLength: 600 })
    })

    test('a player who is not in a game is inactive', async () => {
        riotAnswers({ account, spectator: riotError(404) })

        const res = await status()

        expect(res.status).toBe(200)
        expect(await res.json()).toEqual({ active: false, gameLength: null })
    })

    test('an unknown Riot ID is inactive, not an error', async () => {
        riotAnswers({ account: riotError(404) })

        const res = await status()

        expect(res.status).toBe(200)
        expect(await res.json()).toEqual({ active: false, gameLength: null })
    })

    test.each([
        ['the spectator lookup', { account, spectator: riotError(500) }],
        ['the account lookup', { account: riotError(500) }],
    ])(
        'a Riot failure in %s is an error, not "game ended"',
        async (_where, answers) => {
            riotAnswers(answers)

            const res = await status()

            expect(res.status).toBe(502)
            expect(await res.json()).not.toHaveProperty('active')

            expect(warnLog).toHaveBeenCalled()
            expect(errorLog).not.toHaveBeenCalled()
        }
    )

    test.each([
        [
            'a custom game (no queue id)',
            {
                ...RANKED_GAME,
                gameQueueConfigId: undefined,
                gameType: 'CUSTOM_GAME',
            },
        ],
        [
            'a co-op game with bots (no puuid)',
            {
                ...RANKED_GAME,
                gameQueueConfigId: 890,
                participants: [
                    ...RANKED_GAME.participants,
                    { bot: true, championId: 22, puuid: null, teamId: 200 },
                ],
            },
        ],
    ])('a player in %s is inactive', async (_name, game) => {
        riotAnswers({ account, spectator: () => Response.json(game) })

        const res = await status()

        expect(res.status).toBe(200)
        expect(await res.json()).toEqual({ active: false, gameLength: null })
    })

    test('a ranked game Riot sends in another shape is a 502 naming the endpoint', async () => {
        const { observers: _observers, ...withoutObservers } = RANKED_GAME
        riotAnswers({
            account,
            spectator: () => Response.json(withoutObservers),
        })

        const res = await status()

        expect(res.status).toBe(502)
        expect(errorLog).toHaveBeenCalledWith(
            expect.objectContaining({ endpoint: 'spectator-v5' }),
            expect.any(String)
        )
    })

    test('a database failure is an error too', async () => {
        riotAnswers({ account, spectator: () => Response.json(RANKED_GAME) })
        database.query = () => Promise.reject(new Error('connection refused'))

        expect((await status()).status).toBe(502)
    })

    test('a failure that merely mentions 404 is not "unknown Riot ID"', async () => {
        riotAnswers({
            account: riotError(500, 'Request failed for match 4041'),
        })

        expect((await status()).status).toBe(502)
    })

    test('an unknown region is rejected before Riot is asked', async () => {
        riotAnswers({ account })

        expect(
            (
                await get(
                    '/api/live/status?gameName=Hide&tagLine=KR1&region=atlantis'
                )
            ).status
        ).toBe(400)
        expect(riotRequests).toEqual([])
    })
})

describe('GET /api/live/check', () => {
    const check = (query: string) => get(`/api/live/check?${query}`, false)

    test('answers with the game', async () => {
        riotAnswers({ account, spectator: () => Response.json(RANKED_GAME) })

        const res = await check(
            'gameName=Hide%20on%20bush&tagLine=KR1&region=KR'
        )

        expect(res.status).toBe(200)
        expect(await res.json()).toMatchObject({
            gameId: 1,
            participants: [{ player: null, puuid: 'p', summoner: null }],
        })
    })

    test('a known pro comes with their nationalities', async () => {
        riotAnswers({ account, spectator: () => Response.json(RANKED_GAME) })
        answerByTable({
            player_nationalities: () => [{ code: 'kr', playerId: 7 }],
            summoners: () => [
                {
                    player: {
                        id: 7,
                        photo: null,
                        role: 'Mid',
                        rosterName: 'Faker',
                        slug: 'faker',
                    },
                    summoner: {
                        gameName: 'Hide on bush',
                        id: 'p',
                        playerId: 7,
                        tagLine: 'KR1',
                    },
                },
            ],
        })

        const res = await check(
            'gameName=Hide%20on%20bush&tagLine=KR1&region=KR'
        )

        expect(await res.json()).toMatchObject({
            participants: [
                { player: { nationalities: [{ code: 'kr' }], slug: 'faker' } },
            ],
        })
    })

    test('an unknown Riot ID is a 404', async () => {
        riotAnswers({ account: riotError(404) })

        expect(
            (await check('gameName=Nobody&tagLine=KR1&region=KR')).status
        ).toBe(404)
    })

    test.each(['atlantis', '', 'EUW/../x'])(
        'rejects region %p',
        async region => {
            riotAnswers({ account })

            expect(
                (
                    await check(
                        `gameName=Hide&tagLine=KR1&region=${encodeURIComponent(region)}`
                    )
                ).status
            ).toBe(400)
            expect(riotRequests).toEqual([])
        }
    )

    test.each([
        ['tagLine', 'x/../../lol/status/v4'],
        ['tagLine', 'a?b'],
        ['tagLine', 'a#b'],
        ['gameName', '..'],
        ['gameName', 'a\\b'],
        ['gameName', 'x'.repeat(33)],
    ])('rejects %s %p', async (field, value) => {
        riotAnswers({ account })
        const query = new URLSearchParams({
            gameName: 'Hide',
            region: 'kr',
            tagLine: 'KR1',
        })
        query.set(field, value)

        expect((await check(query.toString())).status).toBe(400)
        expect(riotRequests).toEqual([])
    })

    test('a missing Riot ID is rejected', async () => {
        expect((await check('region=kr')).status).toBe(400)
    })

    test('spellings of one lookup share a cache entry', async () => {
        riotAnswers({ account, spectator: () => Response.json(RANKED_GAME) })

        await check('gameName=Hide%20on%20bush&tagLine=KR1&region=EUW')
        const lookups = riotRequests.length
        const res = await check(
            'gameName=hide%20on%20bush&tagLine=kr1&region=euw1'
        )

        expect(res.status).toBe(200)
        expect(riotRequests).toHaveLength(lookups)
    })

    test('the region defaults to EUW', async () => {
        riotAnswers({ account, spectator: riotError(404) })

        await check('gameName=Hide&tagLine=KR1')

        expect(riotRequests[0]).toStartWith('https://europe.api.riotgames.com/')
    })
})

describe('GET /api/live/active', () => {
    beforeEach(() => {
        cacheRedis.entries.set('live:active-games', '[{"gameId":1}]')
    })

    test('is never marked public', async () => {
        const res = await get('/api/live/active')

        expect(await res.json()).toEqual([{ gameId: 1 }])
        expect(res.headers.get('Cache-Control')).toBe('private, no-store')
    })

    test('a cached answer is not served without a token', async () => {
        expect((await get('/api/live/active', false)).status).toBe(401)
    })
})

describe('GET /api/live/active scan', () => {
    const PRO = {
        gameName: 'Hide on bush',
        leaguePoints: 1500,
        playerId: 1,
        playerPhoto: null,
        playerRole: 'mid',
        playerRosterName: 'Faker',
        playerSlug: 'faker',
        playerTeamId: 1,
        puuid: 'puuid-1',
        rank: 'CHALLENGER I',
        region: 'KR',
        tagLine: 'KR1',
    }
    const LIVE_GAME = {
        bannedChampions: [],
        gameId: 9,
        gameLength: 400,
        gameQueueConfigId: 420,
        gameStartTime: 1,
        observers: { encryptionKey: 'key' },
        participants: [
            {
                championId: 7,
                puuid: 'puuid-1',
                spell1Id: 4,
                spell2Id: 14,
                teamId: 100,
            },
        ],
        platformId: 'KR',
    }

    beforeEach(() => {
        const answers: unknown[][] = [
            [PRO],
            [{ code: 'KR', playerId: 1 }],
            [PRO],
        ]
        database.query = () => Promise.resolve(answers.shift() ?? [])
    })
    afterEach(() => {
        jest.useRealTimers()
    })

    test('a list of games is cached', async () => {
        globalThis.fetch = (() =>
            Promise.resolve(
                Response.json(LIVE_GAME)
            )) as unknown as typeof fetch

        const res = await get('/api/live/active')

        expect(
            ((await res.json()) as { gameId: number }[]).map(
                game => game.gameId
            )
        ).toEqual([9])
        expect(cacheRedis.entries.has('live:active-games')).toBe(true)
    })

    test('an empty list from a scan that ran out of time is served but not cached', async () => {
        const token = await createAdminToken()
        jest.useFakeTimers()
        const riotAsked = Promise.withResolvers<undefined>()
        globalThis.fetch = (() => {
            riotAsked.resolve(undefined)
            return new Promise(() => {})
        }) as unknown as typeof fetch

        const pending = app.request('/api/live/active', {
            headers: { Authorization: `Bearer ${token}` },
        })
        await riotAsked.promise
        jest.advanceTimersByTime(8000)
        const res = await pending

        expect(res.status).toBe(200)
        expect(await res.json()).toEqual([])
        expect(res.headers.get('Cache-Control')).toBe('no-store')
        expect(cacheRedis.entries.has('live:active-games')).toBe(false)
    })
})
