import { afterEach, beforeEach, describe, expect, test } from 'bun:test'
import { TimeoutError } from 'es-toolkit'
import * as riot from './index.ts'

// Set before the first call builds the lazy twisted client, so no real key is ever used.
process.env.RIOT_API_KEY = 'RGAPI-test'

const realFetch = globalThis.fetch
const realSetTimeout = globalThis.setTimeout
let requested: string[] = []

function riotAnswers(respond: (url: string) => Promise<Response>) {
    globalThis.fetch = ((input: RequestInfo | URL) => {
        const url = input instanceof Request ? input.url : input.toString()
        requested.push(url)
        return respond(url)
    }) as typeof fetch
}

beforeEach(() => {
    requested = []
})
afterEach(() => {
    globalThis.fetch = realFetch
    globalThis.setTimeout = realSetTimeout
})

const calls: [string, () => Promise<unknown>][] = [
    ['getAccountByRiotId', () => riot.getAccountByRiotId('Hide on bush', 'KR1', 'kr')],
    ['getAccountByPuuid', () => riot.getAccountByPuuid('p', 'kr')],
    ['getActiveRegion', () => riot.getActiveRegion('p', 'kr')],
    ['getSummonerByPuuid', () => riot.getSummonerByPuuid('p', 'kr')],
    ['getLeagueEntriesByPuuid', () => riot.getLeagueEntriesByPuuid('p', 'kr')],
    ['getChallengerLeague', () => riot.getChallengerLeague('kr')],
    ['getGrandmasterLeague', () => riot.getGrandmasterLeague('kr')],
    ['getMasterLeague', () => riot.getMasterLeague('kr')],
    ['getMatchIdsByPuuid', () => riot.getMatchIdsByPuuid('p', 'kr')],
    ['getMatchById', () => riot.getMatchById('KR_1', 'kr')],
    ['getMatchTimeline', () => riot.getMatchTimeline('KR_1', 'kr')],
    ['getActiveGame', () => riot.getActiveGame('p', 'kr')],
]

// Regression: only the match-v5 calls had a timeout, so one stalled socket froze the
// summoner-refresh job (concurrency 1) and every scheduler tick queued behind it.
describe('when Riot never answers', () => {
    beforeEach(() => {
        riotAnswers(() => new Promise<Response>(() => {}))
        // Same trick as cargo.test.ts: timers fire at once so the 15 s timeout costs nothing.
        globalThis.setTimeout = ((callback: () => void) => {
            queueMicrotask(callback)
            return 0
        }) as unknown as typeof setTimeout
    })

    test.each(calls)('%s rejects with a timeout', async (_name, call) => {
        const outcome = await Promise.race([
            call().then(
                () => 'resolved',
                (error: unknown) => (error instanceof TimeoutError ? 'timeout' : String(error)),
            ),
            new Promise((resolve) => realSetTimeout(() => resolve('still pending'), 50)),
        ])

        expect(requested).toHaveLength(1)
        expect(outcome).toBe('timeout')
    })
})

describe('when Riot answers', () => {
    test('the response body is returned', async () => {
        riotAnswers(() => Promise.resolve(Response.json({ puuid: 'p', gameName: 'Hide on bush', tagLine: 'KR1' })))

        expect(await riot.getAccountByRiotId('Hide on bush', 'KR1', 'kr')).toEqual({ puuid: 'p', gameName: 'Hide on bush', tagLine: 'KR1' })
        expect(requested).toEqual(['https://asia.api.riotgames.com/riot/account/v1/accounts/by-riot-id/Hide%20on%20bush/KR1'])
    })

    test('a spectator 404 means the player is not in a game', async () => {
        riotAnswers(() => Promise.resolve(Response.json({ status: { status_code: 404 } }, { status: 404 })))

        expect(await riot.getActiveGame('p', 'kr')).toBeNull()
    })

    // The response is checked where it enters, not where a missing field is first read.
    test('an active game missing a field we read is refused at the boundary', async () => {
        riotAnswers(() => Promise.resolve(Response.json({ gameId: 1, participants: [] })))

        await expect(riot.getActiveGame('p', 'kr')).rejects.toBeInstanceOf(riot.RiotResponseError)
    })

    test('an active game is returned with the fields something reads', async () => {
        const game = {
            gameId: 1,
            gameQueueConfigId: 420,
            gameStartTime: 0,
            gameLength: 600,
            platformId: 'KR',
            observers: { encryptionKey: 'k' },
            bannedChampions: [],
            participants: [{ puuid: 'p', teamId: 100, championId: 1, spell1Id: 4, spell2Id: 14 }],
        }
        riotAnswers(() => Promise.resolve(Response.json({ ...game, gameMode: 'CLASSIC' })))

        expect(await riot.getActiveGame('p', 'kr')).toEqual(game)
    })

    test('a match missing a participant field is refused at the boundary', async () => {
        riotAnswers(() =>
            Promise.resolve(
                Response.json({
                    metadata: {},
                    info: { gameDuration: 1, gameStartTimestamp: 0, gameVersion: '1', participants: [{ puuid: 'p' }], teams: [] },
                }),
            ),
        )

        await expect(riot.getMatchById('KR_1', 'kr')).rejects.toBeInstanceOf(riot.RiotResponseError)
    })

    test('any other spectator failure is thrown with its status', async () => {
        riotAnswers(() => Promise.resolve(Response.json({ status: { status_code: 403 } }, { status: 403 })))

        expect(await riot.getActiveGame('p', 'kr').catch((error) => riot.riotErrorStatus(error))).toBe(403)
    })
})
