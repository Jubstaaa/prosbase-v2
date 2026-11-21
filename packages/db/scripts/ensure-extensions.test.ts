import { describe, expect, test } from 'bun:test'
import type { Sql } from 'postgres'
import { ensureExtensions } from './ensure-extensions.ts'

// A stand-in for the postgres client that records every statement and answers the three
// lookups the script makes. Only what ensureExtensions calls is implemented.
function fakeClient({ tableExists, extensionAvailable = true }: { tableExists: boolean; extensionAvailable?: boolean }) {
    const statements: string[] = []
    const answer = (text: string): unknown[] => {
        if (text.includes('pg_available_extensions')) return extensionAvailable ? [{ '?column?': 1 }] : []
        if (text.includes('current_database()')) return [{ name: 'prosbase' }]
        if (text.includes('to_regclass')) return [{ exists: tableExists }]
        return []
    }
    const tagged = (strings: TemplateStringsArray, ...values: unknown[]) => {
        const text = strings.reduce((query, part, index) => query + part + (index < values.length ? `$${index + 1}` : ''), '')
        statements.push(text)
        return Promise.resolve(answer(text))
    }
    const unsafe = (text: string) => {
        statements.push(text)
        return Promise.resolve(answer(text))
    }
    return { sql: Object.assign(tagged, { unsafe }) as unknown as Sql, statements }
}

describe('ensureExtensions', () => {
    test('installs pg_trgm and sets the search threshold', async () => {
        const { sql, statements } = fakeClient({ tableExists: true })

        await ensureExtensions(sql, () => {})

        expect(statements).toContain('create extension if not exists "pg_trgm"')
        expect(statements).toContain('alter database "prosbase" set pg_trgm.similarity_threshold = 0.2')
    })

    test('tunes summoners_match_info analyze once push has created the table', async () => {
        const { sql, statements } = fakeClient({ tableExists: true })

        await ensureExtensions(sql, () => {})

        expect(statements).toContain('alter table summoners_match_info set (autovacuum_analyze_scale_factor = 0.005)')
    })

    // It runs before push, so on an empty database (db:setup, a fresh volume) the table is not
    // there yet; failing here used to stop db:setup before push could create it.
    test('skips that setting and says so on a database push has not filled yet', async () => {
        const { sql, statements } = fakeClient({ tableExists: false })
        const logged: string[] = []

        await ensureExtensions(sql, (line) => logged.push(line))

        expect(statements.some((text) => text.startsWith('alter table summoners_match_info'))).toBe(false)
        expect(logged).toContain('[ensure-extensions] summoners_match_info not created yet; its analyze setting waits for the next run')
    })

    test('stops when the server does not offer an extension', async () => {
        const { sql } = fakeClient({ tableExists: true, extensionAvailable: false })

        await expect(ensureExtensions(sql, () => {})).rejects.toThrow('extension "pg_trgm" is not available on this server')
    })
})
