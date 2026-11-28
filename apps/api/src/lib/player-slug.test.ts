import { describe, expect, test } from 'bun:test'
import { PgDialect } from 'drizzle-orm/pg-core'

import { playerSlugIs } from './player-slug.ts'

describe('playerSlugIs', () => {
    const { params, sql } = new PgDialect().sqlToQuery(playerSlugIs('FAKER'))

    test('prefers the exact slug, then any casing of it', () => {
        expect(sql).toContain('where p.slug = $1')
        expect(sql).toContain('where lower(p.slug) = lower($2)')
        expect(sql.indexOf('p.slug = $1')).toBeLessThan(
            sql.indexOf('lower(p.slug)')
        )
        expect(params).toEqual(['FAKER', 'FAKER'])
    })
})
