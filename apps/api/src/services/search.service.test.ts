import { describe, expect, test } from 'bun:test'
import { PgDialect } from 'drizzle-orm/pg-core'
import { parseRiotId, playerMatches, playerRelevance } from './search.service.ts'

const render = (fragment: Parameters<PgDialect['sqlToQuery']>[0]) => new PgDialect().sqlToQuery(fragment)

describe('fuzzy matching', () => {
    // Regression: similarity() in WHERE cannot use the gin_trgm_ops indexes, so every
    // uncached search ran sequential scans (299 ms on summoners). The % operator can.
    test('filters with the trigram operator, not the similarity() function', () => {
        const { sql, params } = render(playerMatches('fkaer'))

        expect(sql).toContain('"players"."roster_name" % $')
        expect(sql).toContain('"players"."real_name" % $')
        expect(sql).not.toContain('similarity(')
        // The threshold is a database setting now, so no number is bound for it.
        expect(params.filter((param) => typeof param === 'number')).toEqual([])
    })

    test('still ranks by similarity score', () => {
        const ordering = playerRelevance('fkaer')
            .map((fragment) => render(fragment).sql)
            .join(', ')

        expect(ordering).toContain('similarity(')
    })
})

describe('parseRiotId', () => {
    test('plain name has no tag', () => {
        expect(parseRiotId('Faker')).toEqual({ name: 'Faker', tagLine: null })
    })

    test('splits a full Riot ID', () => {
        expect(parseRiotId('Hide on bush#KR1')).toEqual({ name: 'Hide on bush', tagLine: 'KR1' })
    })

    test('trims around the separator', () => {
        expect(parseRiotId('Chovy #KR2')).toEqual({ name: 'Chovy', tagLine: 'KR2' })
    })

    test('a trailing hash is not a tag', () => {
        expect(parseRiotId('Caps#')).toEqual({ name: 'Caps', tagLine: null })
    })

    // Falling back to the raw query keeps a leading-hash search matchable instead of
    // searching for an empty name, which would return the whole table's prefix matches.
    test('leading hash falls back to the raw query', () => {
        expect(parseRiotId('#KR1')).toEqual({ name: '#KR1', tagLine: 'KR1' })
    })

    test('only the first hash separates name from tag', () => {
        expect(parseRiotId('a#b#c')).toEqual({ name: 'a', tagLine: 'b#c' })
    })
})
