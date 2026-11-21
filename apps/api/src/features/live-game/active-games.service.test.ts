import { afterEach, beforeEach, describe, expect, jest, spyOn, test } from 'bun:test'
import { database, requestUrl, type LogSpy } from '../../test/setup.ts'
import { createLogger } from '../../logger.ts'
import { getActiveProGames } from './active-games.service.ts'

let warnLog: LogSpy

const SCAN_DEADLINE_MS = 8000

interface Pro {
    puuid: string
    playerId: number
    name: string
}

const pro = (n: number): Pro => ({ puuid: `puuid-${n}`, playerId: n, name: `Pro${n}` })

const summonerRow = ({ puuid, playerId, name }: Pro) => ({
    puuid,
    gameName: `${name}Acc`,
    tagLine: 'KR1',
    region: 'KR',
    rank: 'CHALLENGER I',
    leaguePoints: 1000 - playerId,
    playerId,
    playerRosterName: name,
    playerSlug: name.toLowerCase(),
    playerRole: 'mid',
    playerPhoto: null,
    playerTeamId: 1,
})

const game = (gameId: number, participants: Array<{ puuid: string; championId?: number; teamId?: number }>, overrides = {}) => ({
    gameId,
    platformId: 'KR',
    gameQueueConfigId: 420,
    gameLength: 400,
    gameStartTime: 1_700_000_000_000,
    observers: { encryptionKey: `key-${gameId}` },
    bannedChampions: [],
    participants: participants.map((p) => ({ championId: 1, teamId: 100, spell1Id: 4, spell2Id: 14, ...p })),
    ...overrides,
})

// The scan's queries arrive in a fixed order: the Challenger/GM pros, their nationalities,
// then per game found the pros in it (and nationalities of any pro not seen yet).
function databaseAnswers(...answers: unknown[][]) {
    database.query = () => Promise.resolve(answers.shift() ?? [])
}

type SpectatorAnswer = Response | 'hang'
const realFetch = globalThis.fetch
let spectatorRequests: string[] = []
// Settles when Riot is first left hanging, so a test knows the scan is now stuck.
let riotStalled = Promise.withResolvers<void>()

function riotAnswers(answer: (puuid: string) => SpectatorAnswer) {
    globalThis.fetch = (async (input: RequestInfo | URL) => {
        const url = requestUrl(input)
        if (!url.includes('/spectator/')) throw new Error(`Unexpected request to ${url}`)
        const puuid = decodeURIComponent(url.split('/').pop()!.split('?')[0]!)
        spectatorRequests.push(puuid)
        const result = answer(puuid)
        if (result !== 'hang') return result
        riotStalled.resolve()
        return new Promise<Response>(() => {})
    }) as typeof fetch
}

const notInGame = () => Response.json({ status: { status_code: 404 } }, { status: 404 })
const inGame = (body: object) => Response.json(body)

beforeEach(() => {
    spectatorRequests = []
    riotStalled = Promise.withResolvers<void>()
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
        // A pro without a team is not scanned, but is still named when found in a scanned game.
        const teamless = pro(2)
        databaseAnswers(
            [summonerRow(faker)],
            [{ playerId: 1, code: 'KR' }],
            [summonerRow(faker), summonerRow(teamless)],
            [{ playerId: 2, code: 'VN' }],
        )
        riotAnswers(() =>
            inGame(
                game(77, [
                    { puuid: faker.puuid, championId: 7, teamId: 100 },
                    { puuid: teamless.puuid, championId: 99, teamId: 200 },
                    { puuid: 'random-player', championId: 3, teamId: 200 },
                ]),
            ),
        )

        const games = await getActiveProGames()

        expect(games).toEqual([
            {
                gameId: 77,
                platformId: 'KR',
                encryptionKey: 'key-77',
                gameStartTime: 1_700_000_000_000,
                gameLength: 400,
                region: 'KR',
                // eslint-disable-next-line @typescript-eslint/no-unsafe-assignment -- bun-types types asymmetric matchers as any
                proPlayers: [
                    expect.objectContaining({ rosterName: 'Pro1', slug: 'pro1', nationalities: ['KR'], championId: 7, teamId: 100 }),
                    expect.objectContaining({ rosterName: 'Pro2', slug: 'pro2', nationalities: ['VN'], championId: 99, teamId: 200 }),
                ],
            },
        ])
    })

    // A pro with no nationality rows used to look like one never asked about, so every game
    // they were found in queried their nationalities again.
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
        databaseAnswers([summonerRow(a), summonerRow(b)], [], [summonerRow(a), summonerRow(b)])
        riotAnswers(() => inGame(game(5, [{ puuid: a.puuid }, { puuid: b.puuid }])))

        const games = await getActiveProGames()

        expect(games.map((g) => g.gameId)).toEqual([5])
        expect(games[0]!.proPlayers).toHaveLength(2)
    })

    // Spectating needs Riot's ~3 minute delay to have passed, and late games are not worth
    // joining; other queues are not what the desktop app streams.
    test.each([
        ['not in a game', notInGame()],
        ['in a flex game', inGame(game(1, [{ puuid: 'puuid-1' }], { gameQueueConfigId: 440 }))],
        ['in a game younger than the spectator delay', inGame(game(1, [{ puuid: 'puuid-1' }], { gameLength: 199 }))],
        ['in a game already 15 minutes in', inGame(game(1, [{ puuid: 'puuid-1' }], { gameLength: 900 }))],
    ])('skips a pro who is %s', async (_case, response) => {
        databaseAnswers([summonerRow(pro(1))], [])
        riotAnswers(() => response)

        expect(await getActiveProGames()).toEqual([])
    })

    test('puts the games with the most pros first', async () => {
        const [a, b, c] = [pro(1), pro(2), pro(3)]
        databaseAnswers([summonerRow(a), summonerRow(b), summonerRow(c)], [], [summonerRow(a)], [summonerRow(b), summonerRow(c)])
        riotAnswers((puuid) =>
            puuid === a.puuid ? inGame(game(1, [{ puuid: a.puuid }])) : inGame(game(2, [{ puuid: b.puuid }, { puuid: c.puuid }])),
        )

        const games = await getActiveProGames()

        expect(games.map((g) => g.gameId)).toEqual([2, 1])
    })

    test('a Riot failure for one account does not lose the others, and is logged once', async () => {
        const [a, b, c] = [pro(1), pro(2), pro(3)]
        databaseAnswers([summonerRow(a), summonerRow(b), summonerRow(c)], [], [summonerRow(c)])
        riotAnswers((puuid) =>
            puuid === c.puuid ? inGame(game(3, [{ puuid: c.puuid }])) : Response.json({}, { status: 500, statusText: 'Internal' }),
        )

        const games = await getActiveProGames()

        expect(games.map((g) => g.gameId)).toEqual([3])
        expect(warnLog).toHaveBeenCalledTimes(1)
    })

    // An outage passes; a ranked game Riot sends in a shape we cannot read means the schema
    // needs fixing, so it is counted on its own line, at error.
    test('ranked games in an unreadable shape are logged apart from outages, at error', async () => {
        const [a, b, c] = [pro(1), pro(2), pro(3)]
        databaseAnswers([summonerRow(a), summonerRow(b), summonerRow(c)], [], [summonerRow(c)])
        const errorLog = spyOn(createLogger('live'), 'error')
        riotAnswers((puuid) => {
            if (puuid === c.puuid) return inGame(game(3, [{ puuid: c.puuid }]))
            if (puuid === a.puuid) return inGame({ gameQueueConfigId: 420, gameId: 1 })
            return Response.json({}, { status: 500, statusText: 'Internal' })
        })

        const games = await getActiveProGames()

        expect(games.map((g) => g.gameId)).toEqual([3])
        expect(warnLog).toHaveBeenCalledTimes(1)
        expect(errorLog).toHaveBeenCalledTimes(1)
        expect(errorLog.mock.calls[0]![0]).toMatchObject({ unreadable: 1, endpoint: 'spectator-v5' })
        errorLog.mockRestore()
    })

    test('a database failure is an error, not an empty list', async () => {
        database.query = () => Promise.reject(new Error('connection refused'))

        await expect(getActiveProGames()).rejects.toThrow('connection refused')
    })

    describe('deadline', () => {
        // A batch is 250 accounts; the second batch here never hears back from Riot.
        const pros = Array.from({ length: 251 }, (_, i) => pro(i + 1))

        test('returns the games found so far when Riot stalls, instead of outliving the edge timeout', async () => {
            jest.useFakeTimers()
            const first = pros[0]!
            databaseAnswers(pros.map(summonerRow), [{ playerId: 1, code: 'KR' }], [summonerRow(first)])
            riotAnswers((puuid) => {
                if (puuid === first.puuid) return inGame(game(1, [{ puuid: first.puuid }]))
                if (puuid === pros[250]!.puuid) return 'hang'
                return notInGame()
            })

            let settled: Awaited<ReturnType<typeof getActiveProGames>> | null = null
            const pending = getActiveProGames().then((games) => (settled = games))
            // The stalled account is in the second batch, so the first batch is done by now.
            await riotStalled.promise
            expect(database.queries).toBe(3)

            jest.advanceTimersByTime(SCAN_DEADLINE_MS - 1)
            await Promise.resolve()
            expect(settled).toBeNull()

            jest.advanceTimersByTime(1)
            await pending

            expect(settled!.map((g) => g.gameId)).toEqual([1])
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
