import { afterEach, beforeEach, describe, expect, test } from 'bun:test'
import { TimeoutError } from 'es-toolkit'

import coopGameWithBots from './fixtures/spectator-coop-bots.json'
import customGame from './fixtures/spectator-custom.json'
import rankedGame from './fixtures/spectator-ranked.json'
import * as riot from './index.ts'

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
    [
        'getAccountByRiotId',
        () => riot.getAccountByRiotId('Hide on bush', 'KR1', 'kr'),
    ],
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
    ['getActiveRankedGame', () => riot.getActiveRankedGame('p', 'kr')],
]

describe('when Riot never answers', () => {
    beforeEach(() => {
        riotAnswers(() => new Promise<Response>(() => {}))

        globalThis.setTimeout = ((callback: () => void) => {
            queueMicrotask(callback)
            return 0
        }) as unknown as typeof setTimeout
    })

    test.each(calls)('%s rejects with a timeout', async (_name, call) => {
        const outcome = await Promise.race([
            call().then(
                () => 'resolved',
                (error: unknown) =>
                    error instanceof TimeoutError &&
                    /^Riot \S+ timed out/.test(error.message)
                        ? 'timeout'
                        : String(error)
            ),
            new Promise(resolve =>
                realSetTimeout(() => resolve('still pending'), 50)
            ),
        ])

        expect(requested).toHaveLength(1)
        expect(outcome).toBe('timeout')
    })
})

describe('when Riot answers', () => {
    test('the response body is returned', async () => {
        riotAnswers(() =>
            Promise.resolve(
                Response.json({
                    gameName: 'Hide on bush',
                    puuid: 'p',
                    tagLine: 'KR1',
                })
            )
        )

        expect(
            await riot.getAccountByRiotId('Hide on bush', 'KR1', 'kr')
        ).toEqual({ gameName: 'Hide on bush', puuid: 'p', tagLine: 'KR1' })
        expect(requested).toEqual([
            'https://asia.api.riotgames.com/riot/account/v1/accounts/by-riot-id/Hide%20on%20bush/KR1',
        ])
    })

    test('a spectator 404 means the player is not in a game', async () => {
        riotAnswers(() =>
            Promise.resolve(
                Response.json({ status: { status_code: 404 } }, { status: 404 })
            )
        )

        expect(await riot.getActiveRankedGame('p', 'kr')).toBeNull()
    })

    test('a ranked solo game is returned with the fields something reads', async () => {
        riotAnswers(() => Promise.resolve(Response.json(rankedGame)))

        const game = await riot.getActiveRankedGame('p', 'kr')

        expect(game).toMatchObject({
            gameId: rankedGame.gameId,
            gameQueueConfigId: 420,
            observers: { encryptionKey: rankedGame.observers.encryptionKey },
        })
        expect(
            game?.participants.map(p => [p.puuid, p.championId, p.spell1Id])
        ).toEqual([
            ['puuid-blue-1', 103, 4],
            ['puuid-red-1', 266, 4],
        ])
        expect(game).not.toHaveProperty('gameMode')
    })

    test.each([
        ['a custom game', customGame],
        ['a co-op game with bots', coopGameWithBots],
    ])('%s is not a ranked game', async (_name, game) => {
        riotAnswers(() => Promise.resolve(Response.json(game)))

        expect(await riot.getActiveRankedGame('p', 'kr')).toBeNull()
    })

    test('a ranked game missing a field we read is refused at the boundary', async () => {
        const { observers: _observers, ...withoutObservers } = rankedGame
        riotAnswers(() => Promise.resolve(Response.json(withoutObservers)))

        await expect(
            riot.getActiveRankedGame('p', 'kr')
        ).rejects.toBeInstanceOf(riot.RiotResponseError)
    })

    test('a match missing a participant field is refused at the boundary', async () => {
        riotAnswers(() =>
            Promise.resolve(
                Response.json({
                    info: {
                        gameDuration: 1,
                        gameStartTimestamp: 0,
                        gameVersion: '1',
                        participants: [{ puuid: 'p' }],
                        teams: [],
                    },
                    metadata: {},
                })
            )
        )

        await expect(riot.getMatchById('KR_1', 'kr')).rejects.toBeInstanceOf(
            riot.RiotResponseError
        )
    })

    test('any other spectator failure is thrown with its status', async () => {
        riotAnswers(() =>
            Promise.resolve(
                Response.json({ status: { status_code: 403 } }, { status: 403 })
            )
        )

        expect(
            await riot
                .getActiveRankedGame('p', 'kr')
                .catch((error: unknown) => riot.riotErrorStatus(error))
        ).toBe(403)
    })
})
