import { afterEach, beforeEach, describe, expect, test } from 'bun:test'

import { ConflictError, NotFoundError } from '../../lib/errors.ts'
import {
    answerByStatement,
    argumentOf,
    cacheRedis,
    database,
    requestUrl,
    statementOf,
    whereParams,
} from '../../test/setup.ts'
import {
    assignSummoner,
    createSummoner,
    deleteSummoner,
    exportSummoners,
    isForeignKeyViolation,
    listSummoners,
    lookupRiotSummoner,
} from './admin-summoners.service.ts'

const postgresError = (code: string) =>
    Object.assign(new Error('postgres error'), { code })

describe('isForeignKeyViolation', () => {
    test('recognises the Postgres code on the error itself', () => {
        expect(isForeignKeyViolation(postgresError('23503'))).toBe(true)
    })

    test('recognises it under the error drizzle wraps around the driver error', () => {
        expect(
            isForeignKeyViolation(
                new Error('Failed query', { cause: postgresError('23503') })
            )
        ).toBe(true)
    })

    test('is false for other failures', () => {
        expect(isForeignKeyViolation(postgresError('23505'))).toBe(false)
        expect(
            isForeignKeyViolation(
                new Error('Failed query', {
                    cause: new Error('connection refused'),
                })
            )
        ).toBe(false)
        expect(
            isForeignKeyViolation(
                new Error('violates foreign key constraint 23503')
            )
        ).toBe(false)
        expect(isForeignKeyViolation(null)).toBe(false)
    })
})

describe('createSummoner', () => {
    beforeEach(() => database.reset())

    const input = {
        gameName: 'Faker',
        leaguePoints: 1000,
        losses: 5,
        profileIcon: 1,
        puuid: 'new-puuid',
        rank: 'CHALLENGER I',
        region: 'KR' as const,
        summonerLevel: 500,
        tagLine: 'KR1',
        wins: 10,
    }

    test('links the earlier games of the account it adds, after the insert', async () => {
        const answers: unknown[] = [undefined, [{ id: 'new-puuid' }], []]
        database.query = () => Promise.resolve(answers.shift())

        const result = await createSummoner(input)

        expect(result).toEqual({ id: 'new-puuid', puuid: 'new-puuid' } as never)

        expect(database.queries).toBe(3)
        expect(answers).toEqual([])
    })

    test('refuses an account that already exists and links nothing', async () => {
        database.query = () =>
            Promise.resolve({
                gameName: 'Faker',
                id: 'new-puuid',
                player: null,
                region: 'KR',
                tagLine: 'KR1',
            })

        await expect(createSummoner(input)).rejects.toBeInstanceOf(
            ConflictError
        )

        expect(database.queries).toBe(1)
    })

    test('says an already added account is not assigned yet', async () => {
        database.query = () =>
            Promise.resolve({
                gameName: 'Caps',
                player: null,
                region: 'EUW',
                tagLine: 'EUW',
            })

        await expect(createSummoner(input)).rejects.toThrow(
            'Caps#EUW (EUW) is already added but not assigned to a player; find it in the list below and assign it'
        )
    })
})

describe('lookupRiotSummoner', () => {
    const realFetch = globalThis.fetch
    beforeEach(() => database.reset())
    afterEach(() => {
        globalThis.fetch = realFetch
    })

    function fakeRiot({
        activeRegion = 'euw1',
        leagues = [] as object[],
    } = {}) {
        const hosts: string[] = []
        globalThis.fetch = ((input: RequestInfo | URL) => {
            const url = new URL(requestUrl(input))
            hosts.push(url.hostname.split('.')[0]!)
            const path = url.pathname
            if (path.includes('/accounts/by-riot-id/'))
                return Promise.resolve(
                    Response.json({
                        gameName: 'Caps',
                        puuid: 'puuid-1',
                        tagLine: 'EUW',
                    })
                )
            if (path.includes('/region/'))
                return Promise.resolve(
                    Response.json({ puuid: 'puuid-1', region: activeRegion })
                )
            if (path.includes('/summoners/by-puuid/'))
                return Promise.resolve(
                    Response.json({ profileIconId: 7, summonerLevel: 300 })
                )
            if (path.includes('/entries/by-puuid/'))
                return Promise.resolve(Response.json(leagues))
            return Promise.resolve(Response.json({}, { status: 404 }))
        }) as typeof fetch
        return hosts
    }

    test('reads rank and record from the solo queue entry of the region the account plays in now', async () => {
        database.query = () => Promise.resolve(undefined)
        const hosts = fakeRiot({
            leagues: [
                {
                    leaguePoints: 10,
                    losses: 1,
                    queueType: 'RANKED_FLEX_SR',
                    rank: 'I',
                    tier: 'GOLD',
                    wins: 1,
                },
                {
                    leaguePoints: 1200,
                    losses: 40,
                    queueType: 'RANKED_SOLO_5x5',
                    rank: 'I',
                    tier: 'CHALLENGER',
                    wins: 90,
                },
            ],
        })

        const summoner = await lookupRiotSummoner('Caps', 'EUW', 'NA')

        expect(summoner).toEqual({
            gameName: 'Caps',
            leaguePoints: 1200,
            losses: 40,
            profileIcon: 7,
            puuid: 'puuid-1',
            rank: 'CHALLENGER I',
            region: 'EUW',
            summonerLevel: 300,
            tagLine: 'EUW',
            wins: 90,
        })
        expect(hosts).toContain('euw1')
        expect(hosts).not.toContain('na1')
    })

    test('reports an unranked account with no rank and zero record', async () => {
        database.query = () => Promise.resolve(undefined)
        fakeRiot()

        expect(await lookupRiotSummoner('Caps', 'EUW', 'EUW')).toMatchObject({
            leaguePoints: 0,
            losses: 0,
            rank: null,
            wins: 0,
        })
    })

    test('refuses an account that is already added, naming the player it belongs to', async () => {
        database.query = () =>
            Promise.resolve({
                gameName: 'Caps',
                player: { rosterName: 'Caps', slug: 'caps' },
                region: 'EUW',
                tagLine: 'EUW',
            })
        fakeRiot()

        const error = await lookupRiotSummoner('Caps', 'EUW', 'EUW').catch(
            (caught: unknown) => caught
        )

        expect(error).toBeInstanceOf(ConflictError)
        expect((error as Error).message).toBe(
            'Caps#EUW (EUW) is already added and assigned to Caps (/player/caps)'
        )
    })
})

describe('summoner list and writes', () => {
    const CACHED_PROFILE = 'players:/api/players/caps:'

    beforeEach(() => {
        database.reset()
        cacheRedis.entries.clear()
        cacheRedis.entries.set(CACHED_PROFILE, '{}')
    })

    test('lists a page of accounts with their total, filtered by the search', async () => {
        const asked = answerByStatement({
            'query summoners': () => [{ id: 'p1' }],
            'select summoners': () => [{ count: '12' }],
        })

        expect(
            await listSummoners(
                { region: 'euw', search: 'caps', unassigned: true },
                { limit: 10, offset: 0 }
            )
        ).toEqual({
            data: [{ id: 'p1', puuid: 'p1' }],
            total: 12,
        } as never)
        expect(whereParams(asked[1]!)).toContain('EUW')
    })

    test.each(['undefined', 'null'])(
        'treats a search of "%s" as no search',
        async search => {
            const asked = answerByStatement({
                'query summoners': () => [],
                'select summoners': () => [],
            })

            expect(
                await listSummoners({ search }, { limit: 10, offset: 0 })
            ).toEqual({ data: [], total: 0 })
            expect(whereParams(asked[1]!)).toEqual([])
        }
    )

    test('exports the filtered accounts', async () => {
        answerByStatement({ 'select summoners': () => [{ gameName: 'Caps' }] })

        expect(await exportSummoners({ search: 'caps' })).toEqual([
            { gameName: 'Caps' },
        ] as never)
    })

    test('assigns an account to a player and drops the player caches', async () => {
        const asked = answerByStatement({
            'update summoners': query => [
                { id: 'p1', ...(argumentOf(query, 'set') as object) },
            ],
        })

        expect(await assignSummoner('p1', 5)).toMatchObject({
            id: 'p1',
            playerId: 5,
            puuid: 'p1',
        })
        expect(whereParams(asked[0]!)).toEqual(['p1'])
        expect(cacheRedis.entries.has(CACHED_PROFILE)).toBe(false)
    })

    test('answers not found when assigning an unknown account', async () => {
        answerByStatement({ 'update summoners': () => [] })

        await expect(assignSummoner('p1', null)).rejects.toBeInstanceOf(
            NotFoundError
        )
        expect(cacheRedis.entries.has(CACHED_PROFILE)).toBe(true)
    })

    test('marks the account deleted and deletes it in one transaction', async () => {
        const asked = answerByStatement({
            'delete summoners': () => [{ id: 'p1' }],
            'insert deleted_summoners': () => [],
        })

        await deleteSummoner('p1')

        expect(
            asked.map(query => [statementOf(query), query.transaction])
        ).toEqual([
            ['delete summoners', 1],
            ['insert deleted_summoners', 1],
        ])
        expect(argumentOf(asked[1]!, 'values')).toEqual({ puuid: 'p1' })
        expect(cacheRedis.entries.has(CACHED_PROFILE)).toBe(false)
    })

    test('answers not found for an unknown account and marks nothing deleted', async () => {
        const asked = answerByStatement({
            'delete summoners': () => [],
            'insert deleted_summoners': () => [],
        })

        await expect(
            deleteSummoner('not-a-stored-puuid')
        ).rejects.toBeInstanceOf(NotFoundError)
        expect(asked.map(statementOf)).not.toContain('insert deleted_summoners')
        expect(cacheRedis.entries.has(CACHED_PROFILE)).toBe(true)
    })

    test('passes on a failure that is not a foreign key violation', async () => {
        answerByStatement({
            'delete summoners': () =>
                Promise.reject(new Error('connection lost')),
            'insert deleted_summoners': () => [],
        })

        await expect(deleteSummoner('p1')).rejects.toThrow('connection lost')
        expect(cacheRedis.entries.has(CACHED_PROFILE)).toBe(true)
    })
})
