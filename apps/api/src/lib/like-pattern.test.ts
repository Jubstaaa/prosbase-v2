import { describe, expect, test } from 'bun:test'
import { PgDialect } from 'drizzle-orm/pg-core'
import { containsPattern, prefixPattern } from './like-pattern.ts'
import { leagueFilter, summonerFilter, teamFilter } from './search-filters.ts'

describe('LIKE patterns', () => {
    test('wildcards and the escape character typed by a user are matched literally', () => {
        expect(containsPattern('_')).toBe('%\\_%')
        expect(containsPattern('100%')).toBe('%100\\%%')
        expect(prefixPattern('a\\b')).toBe('a\\\\b%')
    })

    test('ordinary text is left alone', () => {
        expect(containsPattern('Faker')).toBe('%Faker%')
        expect(prefixPattern('T1')).toBe('T1%')
    })
})

describe('search filters', () => {
    const params = (filter: Parameters<PgDialect['sqlToQuery']>[0]) => new PgDialect().sqlToQuery(filter).params

    // Regression: a search for "_" was the pattern %_%, which matches every non-empty name.
    test('searching for "_" does not match everything', () => {
        expect(params(summonerFilter('_'))).toEqual(['%\\_%'])
        expect(params(teamFilter('_'))).toContain('%\\_%')
        expect(params(leagueFilter('%'))).toContain('%\\%%')
    })
})
