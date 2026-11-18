import { describe, expect, test } from 'bun:test'
import { getTableConfig, PgTable } from 'drizzle-orm/pg-core'
import * as schema from './index.ts'

// Postgres cuts identifiers to 63 bytes. A longer generated name is stored cut short, push then
// sees a different name on every run and drops and re-adds the object; for the match_info
// foreign key that meant re-validating 12M rows under a write-blocking lock on each deploy.
const MAX_IDENTIFIER = 63

const tables = Object.values(schema as Record<string, unknown>).filter((value): value is PgTable => value instanceof PgTable)

describe('schema identifiers', () => {
    test('covers every table', () => {
        expect(tables.length).toBeGreaterThan(10)
    })

    for (const table of tables) {
        const config = getTableConfig(table)

        test(`${config.name}: foreign key and index names fit in 63 characters`, () => {
            const names = [
                ...config.foreignKeys.map((key) => key.getName()),
                ...config.indexes.map((index) => index.config.name ?? ''),
                ...config.uniqueConstraints.map((constraint) => constraint.getName() ?? ''),
            ]
            expect(names.filter((name) => name.length > MAX_IDENTIFIER)).toEqual([])
        })
    }
})
