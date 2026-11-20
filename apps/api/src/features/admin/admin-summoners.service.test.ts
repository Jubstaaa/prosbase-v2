import { beforeEach, describe, expect, test } from 'bun:test'
import { ConflictError } from '../../lib/errors.ts'
import { database } from '../../test/setup.ts'
import { createSummoner, isForeignKeyViolation } from './admin-summoners.service.ts'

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
        database.query = async () => answers.shift() as unknown[]

        const result = await createSummoner(input)

        expect(result).toEqual({ id: 'new-puuid' } as never)
        // lookup, insert, then the link update
        expect(database.queries).toBe(3)
        expect(answers).toEqual([])
    })

    test('refuses an account that already exists and links nothing', async () => {
        database.query = async () => ({ id: 'new-puuid', gameName: 'Faker', tagLine: 'KR1', region: 'KR', player: null }) as never

        await expect(createSummoner(input)).rejects.toBeInstanceOf(ConflictError)

        expect(database.queries).toBe(1)
    })
})
