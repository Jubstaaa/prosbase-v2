import type { Sql } from 'postgres'

import { describe, expect, test } from 'bun:test'

import { ensureExtensions, logNotice } from './ensure-extensions.ts'

function fakeClient({
    extensionAvailable = true,
    tableExists,
}: {
    extensionAvailable?: boolean
    tableExists: boolean
}) {
    const statements: string[] = []
    const answer = (text: string): unknown[] => {
        if (text.includes('pg_available_extensions'))
            return extensionAvailable ? [{ '?column?': 1 }] : []
        if (text.includes('current_database()')) return [{ name: 'prosbase' }]
        if (text.includes('to_regclass')) return [{ exists: tableExists }]
        return []
    }
    const tagged = (strings: TemplateStringsArray, ...values: unknown[]) => {
        const text = strings.reduce(
            (query, part, index) =>
                query + part + (index < values.length ? `$${index + 1}` : ''),
            ''
        )
        statements.push(text)
        return Promise.resolve(answer(text))
    }
    const unsafe = (text: string) => {
        statements.push(text)
        return Promise.resolve(answer(text))
    }
    return {
        sql: Object.assign(tagged, { unsafe }) as unknown as Sql,
        statements,
    }
}

describe('ensureExtensions', () => {
    test('installs pg_trgm and sets the search threshold', async () => {
        const { sql, statements } = fakeClient({ tableExists: true })

        await ensureExtensions(sql, () => {})

        expect(statements).toContain('create extension if not exists "pg_trgm"')
        expect(statements).toContain(
            'alter database "prosbase" set pg_trgm.similarity_threshold = 0.2'
        )
    })

    test('tunes summoners_match_info analyze once push has created the table', async () => {
        const { sql, statements } = fakeClient({ tableExists: true })

        await ensureExtensions(sql, () => {})

        expect(statements).toContain(
            'alter table summoners_match_info set (autovacuum_analyze_scale_factor = 0.005)'
        )
    })

    test('skips that setting and says so on a database push has not filled yet', async () => {
        const { sql, statements } = fakeClient({ tableExists: false })
        const logged: string[] = []

        await ensureExtensions(sql, line => logged.push(line))

        expect(
            statements.some(text =>
                text.startsWith('alter table summoners_match_info')
            )
        ).toBe(false)
        expect(logged).toContain(
            '[ensure-extensions] summoners_match_info not created yet; its analyze setting waits for the next run'
        )
    })

    test('stops when the server does not offer an extension', async () => {
        const { sql } = fakeClient({
            extensionAvailable: false,
            tableExists: true,
        })

        await expect(ensureExtensions(sql, () => {})).rejects.toThrow(
            'extension "pg_trgm" is not available on this server'
        )
    })
})

describe('logNotice', () => {
    function capture() {
        const info: string[] = []
        const error: string[] = []
        return {
            error,
            info,
            out: {
                error: (line: string) => error.push(line),
                info: (line: string) => info.push(line),
            },
        }
    }

    test('drops the "already exists, skipping" notice', () => {
        const { error, info, out } = capture()

        logNotice(
            {
                code: '42710',
                message: 'extension "pg_trgm" already exists, skipping',
                severity: 'NOTICE',
            },
            out
        )

        expect([...info, ...error]).toEqual([])
    })

    test('prints any other notice on one line with its code, detail and hint', () => {
        const { info, out } = capture()

        logNotice(
            {
                code: '00000',
                detail: 'on table x',
                hint: 'none needed',
                message: 'relation created',
                severity: 'NOTICE',
            },
            out
        )
        logNotice({ code: '00000', message: 'plain', severity: 'NOTICE' }, out)

        expect(info).toEqual([
            '[ensure-extensions] NOTICE 00000: relation created (detail: on table x; hint: none needed)',
            '[ensure-extensions] NOTICE 00000: plain',
        ])
    })

    test('sends a warning to stderr', () => {
        const { error, info, out } = capture()

        logNotice(
            {
                code: '01000',
                message: 'something worth reading',
                severity: 'WARNING',
            },
            out
        )

        expect(info).toEqual([])
        expect(error).toEqual([
            '[ensure-extensions] WARNING 01000: something worth reading',
        ])
    })
})
