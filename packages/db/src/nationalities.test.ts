import { describe, expect, test } from 'bun:test'
import { drizzle } from 'drizzle-orm/pg-proxy'
import type { Database } from './connection.ts'

delete process.env.DATABASE_URL
const { loadNationalities } = await import('./index.ts')
const schema = await import('./schema/index.ts')

// pg-proxy hands back rows as value arrays in select order: (player_id, country_code).
function answeringDb(rows: Array<[number, string]>) {
    const statements: { sql: string; params: unknown[] }[] = []
    const db = drizzle(
        (sql, params) => {
            statements.push({ sql, params })
            return Promise.resolve({ rows })
        },
        { schema },
    )
    return { db: db as unknown as Database, statements }
}

describe('loadNationalities', () => {
    test('groups the country codes by player', async () => {
        const { db } = answeringDb([
            [1, 'kr'],
            [2, 'tr'],
            [1, 'us'],
        ])

        const byPlayer = await loadNationalities(db, [1, 2, 3])

        expect(byPlayer.get(1)).toEqual([{ code: 'kr' }, { code: 'us' }])
        expect(byPlayer.get(2)).toEqual([{ code: 'tr' }])
        expect(byPlayer.get(3)).toBeUndefined()
    })

    test('asks only for the given players, each once', async () => {
        const { db, statements } = answeringDb([])

        await loadNationalities(db, [7, 8, 7])

        expect(statements).toHaveLength(1)
        expect(statements[0]!.params).toEqual([7, 8])
    })

    test('does not query for an empty id list', async () => {
        const { db, statements } = answeringDb([])

        expect((await loadNationalities(db, [])).size).toBe(0)
        expect(statements).toEqual([])
    })
})
