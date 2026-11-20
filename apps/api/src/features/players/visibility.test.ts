import { describe, expect, test } from 'bun:test'
import { PgDialect } from 'drizzle-orm/pg-core'
import { visiblePlayerCondition } from './visibility.ts'

describe('visiblePlayerCondition', () => {
    // Deceased players keep their row for history but get no public page.
    test('hides players with a date of death', () => {
        expect(new PgDialect().sqlToQuery(visiblePlayerCondition()).sql).toBe('"players"."deathdate" is null')
    })
})
