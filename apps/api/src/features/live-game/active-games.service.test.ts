import {
    afterEach,
    beforeEach,
    describe,
    expect,
    jest,
    spyOn,
    test,
} from 'bun:test'

import { createLogger } from '@/logger.ts'
import { database, type LogSpy, requestUrl } from '@/test/setup.ts'

import { getActiveProGames } from './active-games.service.ts'

let warnLog: LogSpy

const SCAN_DEADLINE_MS = 8000

interface Pro {
    name: string
    playerId: number
    puuid: string
}

const pro = (n: number): Pro => ({
    name: `Pro${n}`,
    playerId: n,
    puuid: `puuid-${n}`,
})

const summonerRow = ({ name, playerId, puuid }: Pro) => ({
    gameName: `${name}Acc`,
    leaguePoints: 1000 - playerId,
    playerId,
    playerPhoto: null,
    playerRole: 'mid',
    playerRosterName: name,
    playerSlug: name.toLowerCase(),
    playerTeamId: 1,
    puuid,
    rank: 'CHALLENGER I',
    region: 'KR',
    tagLine: 'KR1',
})

const game = (
    gameId: number,
    participants: { championId?: number; puuid: string; teamId?: number }[],
    overrides = {}
) => ({
    bannedChampions: [],
    gameId,
    gameLength: 400,
    gameQueueConfigId: 420,
    gameStartTime: 1_700_000_000_000,
    observers: { encryptionKey: `key-${gameId}` },
    participants: participants.map(p => ({
        championId: 1,
        spell1Id: 4,
        spell2Id: 14,
        teamId: 100,
        ...p,
    })),
    platformId: 'KR',
    ...overrides,
})

type SpectatorAnswer = 'hang' | Promise<Response> | Response

function databaseAnswers(...answers: unknown[][]) {
    database.query = () => Promise.resolve(answers.shift() ?? [])
}
const realFetch = globalThis.fetch
let spectatorRequests: string[] = []

let riotStalled = Promise.withResolvers<undefined>()

function riotAnswers(answer: (puuid: string) => SpectatorAnswer) {
    globalThis.fetch = (async (input: RequestInfo | URL) => {
        const url = requestUrl(input)
        if (!url.includes('/spectator/'))
            throw new Error(`Unexpected request to ${url}`)
        const puuid = decodeURIComponent(url.split('/').pop()!.split('?')[0]!)
        spectatorRequests.push(puuid)
        const result = answer(puuid)
        if (result !== 'hang') return result
        riotStalled.resolve(undefined)
        return new Promise<Response>(() => {})
    }) as typeof fetch
}

async function settleMicrotasks() {
    for (let turn = 0; turn < 50; turn++) await Promise.resolve()
}

const notInGame = () =>
    Response.json({ status: { status_code: 404 } }, { status: 404 })
const inGame = (body: object) => Response.json(body)

beforeEach(() => {
    spectatorRequests = []
    riotStalled = Promise.withResolvers<undefined>()
    database.reset()
    warnLog = spyOn(createLogger('live'), 'warn')
})
afterEach(() => {
    globalThis.fetch = realFetch
    jest.useRealTimers()
    warnLog.mockRestore()
})

describe('getActiveProGames', () => {
    test('asks Riot nothing when no rostered pro is in Challenger or Grandmaster', async () => {
        databaseAnswers([])
        riotAnswers(notInGame)

        expect(await getActiveProGames()).toEqual([])
        expect(spectatorRequests).toEqual([])
    })

    test('describes a live ranked game with every known pro in it', async () => {
        const faker = pro(1)

        const teamless = pro(2)
        databaseAnswers(
            [summonerRow(faker)],
            [{ code: 'KR', playerId: 1 }],
            [summonerRow(faker), summonerRow(teamless)],
            [{ code: 'VN', playerId: 2 }]
        )
        riotAnswers(() =>
            inGame(
                game(77, [
                    { championId: 7, puuid: faker.puuid, teamId: 100 },
                    { championId: 99, puuid: teamless.puuid, teamId: 200 },
                    { championId: 3, puuid: 'random-player', teamId: 200 },
                ])
            )
        )

        const games = await getActiveProGames()

        expect(games).toEqual([
            {
                encryptionKey: 'key-77',
                gameId: 77,
                gameLength: 400,
                gameStartTime: 1_700_000_000_000,
                platformId: 'KR',

                proPlayers: [
                    expect.objectContaining({
                        championId: 7,
                        nationalities: ['KR'],
                        rosterName: 'Pro1',
                        slug: 'pro1',
                        teamId: 100,
                    }),
                    expect.objectContaining({
                        championId: 99,
                        nationalities: ['VN'],
                        rosterName: 'Pro2',
                        slug: 'pro2',
                        teamId: 200,
                    }),
                ],
                region: 'KR',
            },
        ])
    })

    test('does not ask again for the nationalities of a scanned pro who has none', async () => {
        const faker = pro(1)
        databaseAnswers([summonerRow(faker)], [], [summonerRow(faker)])
        riotAnswers(() => inGame(game(77, [{ puuid: faker.puuid }])))

        const games = await getActiveProGames()

        expect(games[0]!.proPlayers[0]!.nationalities).toEqual([])
        expect(database.queries).toBe(3)
    })

    test('lists a game once when several scanned pros are in it', async () => {
        const [a, b] = [pro(1), pro(2)]
        databaseAnswers(
            [summonerRow(a), summonerRow(b)],
            [],
            [summonerRow(a), summonerRow(b)]
        )
        riotAnswers(() =>
            inGame(game(5, [{ puuid: a.puuid }, { puuid: b.puuid }]))
        )

        const games = await getActiveProGames()

        expect(games.map(g => g.gameId)).toEqual([5])
        expect(games[0]!.proPlayers).toHaveLength(2)
    })

    test.each([
        ['not in a game', notInGame()],
        [
            'in a flex game',
            inGame(game(1, [{ puuid: 'puuid-1' }], { gameQueueConfigId: 440 })),
        ],
        [
            'in a game younger than the spectator delay',
            inGame(game(1, [{ puuid: 'puuid-1' }], { gameLength: 199 })),
        ],
        [
            'in a game already 15 minutes in',
            inGame(game(1, [{ puuid: 'puuid-1' }], { gameLength: 900 })),
        ],
    ])('skips a pro who is %s', async (_case, response) => {
        databaseAnswers([summonerRow(pro(1))], [])
        riotAnswers(() => response)

        expect(await getActiveProGames()).toEqual([])
    })

    test('puts the games with the most pros first', async () => {
        const [a, b, c] = [pro(1), pro(2), pro(3)]
        databaseAnswers(
            [summonerRow(a), summonerRow(b), summonerRow(c)],
            [],
            [summonerRow(a)],
            [summonerRow(b), summonerRow(c)]
        )
        riotAnswers(puuid =>
            puuid === a.puuid
                ? inGame(game(1, [{ puuid: a.puuid }]))
                : inGame(game(2, [{ puuid: b.puuid }, { puuid: c.puuid }]))
        )

        const games = await getActiveProGames()

        expect(games.map(g => g.gameId)).toEqual([2, 1])
    })

    test('a Riot failure for one account does not lose the others, and is logged once', async () => {
        const [a, b, c] = [pro(1), pro(2), pro(3)]
        databaseAnswers(
            [summonerRow(a), summonerRow(b), summonerRow(c)],
            [],
            [summonerRow(c)]
        )
        riotAnswers(puuid =>
            puuid === c.puuid
                ? inGame(game(3, [{ puuid: c.puuid }]))
                : Response.json({}, { status: 500, statusText: 'Internal' })
        )

        const games = await getActiveProGames()

        expect(games.map(g => g.gameId)).toEqual([3])
        expect(warnLog).toHaveBeenCalledTimes(1)
    })

    test('ranked games in an unreadable shape are logged apart from outages, at error', async () => {
        const [a, b, c] = [pro(1), pro(2), pro(3)]
        databaseAnswers(
            [summonerRow(a), summonerRow(b), summonerRow(c)],
            [],
            [summonerRow(c)]
        )
        const errorLog = spyOn(createLogger('live'), 'error')
        riotAnswers(puuid => {
            if (puuid === c.puuid) return inGame(game(3, [{ puuid: c.puuid }]))
            if (puuid === a.puuid)
                return inGame({ gameId: 1, gameQueueConfigId: 420 })
            return Response.json({}, { status: 500, statusText: 'Internal' })
        })

        const games = await getActiveProGames()

        expect(games.map(g => g.gameId)).toEqual([3])
        expect(warnLog).toHaveBeenCalledTimes(1)
        expect(errorLog).toHaveBeenCalledTimes(1)
        expect(errorLog.mock.calls[0]![0]).toMatchObject({
            endpoint: 'spectator-v5',
            unreadable: 1,
        })
        errorLog.mockRestore()
    })

    test('a database failure is an error, not an empty list', async () => {
        database.query = () => Promise.reject(new Error('connection refused'))

        await expect(getActiveProGames()).rejects.toThrow('connection refused')
    })

    describe('deadline', () => {
        const pros = Array.from({ length: 251 }, (_, i) => pro(i + 1))

        test('returns the games found so far when Riot stalls, instead of outliving the edge timeout', async () => {
            jest.useFakeTimers()
            const first = pros[0]!
            databaseAnswers(
                pros.map(summonerRow),
                [{ code: 'KR', playerId: 1 }],
                [summonerRow(first)]
            )
            riotAnswers(puuid => {
                if (puuid === first.puuid)
                    return inGame(game(1, [{ puuid: first.puuid }]))
                if (puuid === pros[250]!.puuid) return 'hang'
                return notInGame()
            })

            let settled: Awaited<ReturnType<typeof getActiveProGames>> | null =
                null
            const pending = getActiveProGames().then(games => (settled = games))

            await riotStalled.promise
            expect(database.queries).toBe(3)

            jest.advanceTimersByTime(SCAN_DEADLINE_MS - 1)
            await Promise.resolve()
            expect(settled).toBeNull()

            jest.advanceTimersByTime(1)
            await pending

            expect(settled!.map(g => g.gameId)).toEqual([1])
        })

        test('starts no Riot lookup after the deadline', async () => {
            jest.useFakeTimers()
            const ladder = Array.from({ length: 400 }, (_, i) => pro(i + 1))
            databaseAnswers(ladder.map(summonerRow))
            riotAnswers(
                () =>
                    new Promise(resolve =>
                        setTimeout(() => {
                            resolve(notInGame())
                        }, 1000)
                    )
            )

            const pending = getActiveProGames()
            for (let elapsed = 0; elapsed <= SCAN_DEADLINE_MS; elapsed += 250) {
                await settleMicrotasks()
                jest.advanceTimersByTime(250)
            }
            await pending
            const startedByDeadline = spectatorRequests.length

            for (let tick = 0; tick < 40; tick++) {
                jest.advanceTimersByTime(1000)
                await settleMicrotasks()
            }

            expect(startedByDeadline).toBeLessThan(ladder.length)
            expect(spectatorRequests).toHaveLength(startedByDeadline)
        })

        test('returns an empty list when nothing was found before the deadline', async () => {
            jest.useFakeTimers()
            databaseAnswers([summonerRow(pros[0]!)], [])
            riotAnswers(() => 'hang')

            const pending = getActiveProGames()
            await riotStalled.promise
            jest.advanceTimersByTime(SCAN_DEADLINE_MS)

            expect(await pending).toEqual([])
        })
    })
})
