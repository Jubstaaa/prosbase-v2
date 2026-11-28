import { describe, expect, test } from 'bun:test'
import { PgDialect } from 'drizzle-orm/pg-core'

import { playerMatches, playerRelevance } from './fuzzy-search.ts'

const render = (fragment: Parameters<PgDialect['sqlToQuery']>[0]) =>
    new PgDialect().sqlToQuery(fragment)

describe('fuzzy matching', () => {
    test('filters with the trigram operator, not the similarity() function', () => {
        const { params, sql } = render(playerMatches('fkaer'))

        expect(sql).toContain('"players"."roster_name" % $')
        expect(sql).toContain('"players"."real_name" % $')
        expect(sql).not.toContain('similarity(')

        expect(params.filter(param => typeof param === 'number')).toEqual([])
    })

    test('still ranks by similarity score', () => {
        const ordering = playerRelevance('fkaer')
            .map(fragment => render(fragment).sql)
            .join(', ')

        expect(ordering).toContain('similarity(')
    })
})
