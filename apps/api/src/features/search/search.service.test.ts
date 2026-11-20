import { describe, expect, test } from 'bun:test'
import { PgDialect } from 'drizzle-orm/pg-core'
import { playerMatches, playerRelevance } from './search.service.ts'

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
