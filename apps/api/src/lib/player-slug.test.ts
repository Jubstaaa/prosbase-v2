import { describe, expect, test } from 'bun:test'
import { PgDialect } from 'drizzle-orm/pg-core'
import { playerSlugIs } from './player-slug.ts'

// A SQL builder: what it builds is its behaviour, so this checks the condition itself. The
// services that use it are tested on what they ask for and return.
describe('playerSlugIs', () => {
    const { sql, params } = new PgDialect().sqlToQuery(playerSlugIs('FAKER'))

    test('prefers the exact slug, then any casing of it', () => {
        expect(sql).toContain('where p.slug = $1')
        expect(sql).toContain('where lower(p.slug) = lower($2)')
        expect(sql.indexOf('p.slug = $1')).toBeLessThan(sql.indexOf('lower(p.slug)'))
        expect(params).toEqual(['FAKER', 'FAKER'])
    })
})
