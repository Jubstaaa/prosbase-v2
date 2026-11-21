import { afterEach, beforeEach, describe, expect, test } from 'bun:test'
import { ConflictError, NotFoundError } from '../../lib/errors.ts'
import { answerByStatement, argumentOf, cacheRedis, database, requestUrl, statementOf, whereParams } from '../../test/setup.ts'
import {
    assignSummoner,
    createSummoner,
    deleteSummoner,
    exportSummoners,
    isForeignKeyViolation,
    listSummoners,
    lookupRiotSummoner,
} from './admin-summoners.service.ts'

const postgresError = (code: string) => Object.assign(new Error('postgres error'), { code })

describe('isForeignKeyViolation', () => {
    test('recognises the Postgres code on the error itself', () => {
        expect(isForeignKeyViolation(postgresError('23503'))).toBe(true)
    })

    test('recognises it under the error drizzle wraps around the driver error', () => {
        expect(isForeignKeyViolation(new Error('Failed query', { cause: postgresError('23503') }))).toBe(true)
    })

    test('is false for other failures', () => {
        expect(isForeignKeyViolation(postgresError('23505'))).toBe(false)
        expect(isForeignKeyViolation(new Error('Failed query', { cause: new Error('connection refused') }))).toBe(false)
        expect(isForeignKeyViolation(new Error('violates foreign key constraint 23503'))).toBe(false)
        expect(isForeignKeyViolation(null)).toBe(false)
    })
})

describe('createSummoner', () => {
    // The stub's query counter is process-wide: other test files run before this one in an
    // order that differs between machines, so it is cleared before each test, not after.
    beforeEach(() => database.reset())

    const input = {
        puuid: 'new-puuid',
        gameName: 'Faker',
        tagLine: 'KR1',
        profileIcon: 1,
        summonerLevel: 500,
        region: 'KR' as const,
        rank: 'CHALLENGER I',
        leaguePoints: 1000,
        wins: 10,
        losses: 5,
    }

    // Games the account played before it was added were stored with summoner_id NULL, and
    // stay out of its probuilds and pentakills unless they are linked once it exists.
    test('links the earlier games of the account it adds, after the insert', async () => {
        // findFirst answers undefined for a missing row; insert ... returning answers the row.
        const answers: unknown[] = [undefined, [{ id: 'new-puuid' }], []]
        database.query = () => Promise.resolve(answers.shift())

        const result = await createSummoner(input)

        expect(result).toEqual({ id: 'new-puuid', puuid: 'new-puuid' } as never)
        // lookup, insert, then the link update
        expect(database.queries).toBe(3)
        expect(answers).toEqual([])
    })

    test('refuses an account that already exists and links nothing', async () => {
        database.query = () => Promise.resolve({ id: 'new-puuid', gameName: 'Faker', tagLine: 'KR1', region: 'KR', player: null })

        await expect(createSummoner(input)).rejects.toBeInstanceOf(ConflictError)

        expect(database.queries).toBe(1)
    })

    test('says an already added account is not assigned yet', async () => {
        database.query = () => Promise.resolve({ gameName: 'Caps', tagLine: 'EUW', region: 'EUW', player: null })

        await expect(createSummoner(input)).rejects.toThrow(
            'Caps#EUW (EUW) is already added but not assigned to a player; find it in the list below and assign it',
        )
    })
})

describe('lookupRiotSummoner', () => {
    const realFetch = globalThis.fetch
    beforeEach(() => database.reset())
    afterEach(() => {
        globalThis.fetch = realFetch
    })

    // Answers Riot by the endpoint each call goes to, and remembers the hosts it was asked on.
    function fakeRiot({ activeRegion = 'euw1', leagues = [] as object[] } = {}) {
        const hosts: string[] = []
        globalThis.fetch = ((input: RequestInfo | URL) => {
            const url = new URL(requestUrl(input))
            hosts.push(url.hostname.split('.')[0]!)
            const path = url.pathname
            if (path.includes('/accounts/by-riot-id/'))
                return Promise.resolve(Response.json({ puuid: 'puuid-1', gameName: 'Caps', tagLine: 'EUW' }))
            if (path.includes('/region/')) return Promise.resolve(Response.json({ puuid: 'puuid-1', region: activeRegion }))
            if (path.includes('/summoners/by-puuid/')) return Promise.resolve(Response.json({ profileIconId: 7, summonerLevel: 300 }))
            if (path.includes('/entries/by-puuid/')) return Promise.resolve(Response.json(leagues))
            return Promise.resolve(Response.json({}, { status: 404 }))
        }) as typeof fetch
        return hosts
    }

    test('reads rank and record from the solo queue entry of the region the account plays in now', async () => {
        database.query = () => Promise.resolve(undefined)
        const hosts = fakeRiot({
            leagues: [
                { queueType: 'RANKED_FLEX_SR', tier: 'GOLD', rank: 'I', leaguePoints: 10, wins: 1, losses: 1 },
                { queueType: 'RANKED_SOLO_5x5', tier: 'CHALLENGER', rank: 'I', leaguePoints: 1200, wins: 90, losses: 40 },
            ],
        })

        const summoner = await lookupRiotSummoner('Caps', 'EUW', 'NA')

        expect(summoner).toEqual({
            puuid: 'puuid-1',
            gameName: 'Caps',
            tagLine: 'EUW',
            profileIcon: 7,
            summonerLevel: 300,
            region: 'EUW',
            rank: 'CHALLENGER I',
            leaguePoints: 1200,
            wins: 90,
            losses: 40,
        })
        expect(hosts).toContain('euw1')
        expect(hosts).not.toContain('na1')
    })

    test('reports an unranked account with no rank and zero record', async () => {
        database.query = () => Promise.resolve(undefined)
        fakeRiot()

        expect(await lookupRiotSummoner('Caps', 'EUW', 'EUW')).toMatchObject({ rank: null, leaguePoints: 0, wins: 0, losses: 0 })
    })

    test('refuses an account that is already added, naming the player it belongs to', async () => {
        database.query = () =>
            Promise.resolve({ gameName: 'Caps', tagLine: 'EUW', region: 'EUW', player: { rosterName: 'Caps', slug: 'caps' } })
        fakeRiot()

        const error = await lookupRiotSummoner('Caps', 'EUW', 'EUW').catch((caught: unknown) => caught)

        expect(error).toBeInstanceOf(ConflictError)
        expect((error as Error).message).toBe('Caps#EUW (EUW) is already added and assigned to Caps (/player/caps)')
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

        // `puuid` names the account id the way requests do; `id` stays for clients a release behind.
        expect(await listSummoners({ search: 'caps', unassigned: true, region: 'euw' }, { limit: 10, offset: 0 })).toEqual({
            data: [{ id: 'p1', puuid: 'p1' }],
            total: 12,
        } as never)
        expect(whereParams(asked[1]!)).toContain('EUW')
    })

    // The dashboard's query string can carry the literal text of a missing value.
    test.each(['undefined', 'null'])('treats a search of "%s" as no search', async (search) => {
        const asked = answerByStatement({ 'query summoners': () => [], 'select summoners': () => [] })

        expect(await listSummoners({ search }, { limit: 10, offset: 0 })).toEqual({ data: [], total: 0 })
        expect(whereParams(asked[1]!)).toEqual([])
    })

    test('exports the filtered accounts', async () => {
        answerByStatement({ 'select summoners': () => [{ gameName: 'Caps' }] })

        expect(await exportSummoners({ search: 'caps' })).toEqual([{ gameName: 'Caps' }] as never)
    })

    test('assigns an account to a player and drops the player caches', async () => {
        const asked = answerByStatement({ 'update summoners': (query) => [{ id: 'p1', ...(argumentOf(query, 'set') as object) }] })

        expect(await assignSummoner('p1', 5)).toMatchObject({ id: 'p1', puuid: 'p1', playerId: 5 })
        expect(whereParams(asked[0]!)).toEqual(['p1'])
        expect(cacheRedis.entries.has(CACHED_PROFILE)).toBe(false)
    })

    test('answers not found when assigning an unknown account', async () => {
        answerByStatement({ 'update summoners': () => [] })

        await expect(assignSummoner('p1', null)).rejects.toBeInstanceOf(NotFoundError)
        expect(cacheRedis.entries.has(CACHED_PROFILE)).toBe(true)
    })

    // Ghost discovery skips deleted accounts; marking it in the same transaction as the delete
    // keeps a failed delete from hiding an account that still exists.
    test('marks the account deleted and deletes it in one transaction', async () => {
        const asked = answerByStatement({ 'insert deleted_summoners': () => [], 'delete summoners': () => [{ id: 'p1' }] })

        await deleteSummoner('p1')

        expect(asked.map((query) => [statementOf(query), query.transaction])).toEqual([
            ['delete summoners', 1],
            ['insert deleted_summoners', 1],
        ])
        expect(argumentOf(asked[1]!, 'values')).toEqual({ puuid: 'p1' })
        expect(cacheRedis.entries.has(CACHED_PROFILE)).toBe(false)
    })

    // A tombstone hides the puuid from ghost discovery for good, so an id that names no stored
    // account must not leave one behind.
    test('answers not found for an unknown account and marks nothing deleted', async () => {
        const asked = answerByStatement({ 'insert deleted_summoners': () => [], 'delete summoners': () => [] })

        await expect(deleteSummoner('not-a-stored-puuid')).rejects.toBeInstanceOf(NotFoundError)
        expect(asked.map(statementOf)).not.toContain('insert deleted_summoners')
        expect(cacheRedis.entries.has(CACHED_PROFILE)).toBe(true)
    })

    test('passes on a failure that is not a foreign key violation', async () => {
        answerByStatement({
            'insert deleted_summoners': () => [],
            'delete summoners': () => Promise.reject(new Error('connection lost')),
        })

        await expect(deleteSummoner('p1')).rejects.toThrow('connection lost')
        expect(cacheRedis.entries.has(CACHED_PROFILE)).toBe(true)
    })
})
