import { afterEach, describe, expect, spyOn, test } from 'bun:test'
import { drizzle } from 'drizzle-orm/pg-proxy'
import { sharedLogger } from '@prosbase/shared/logger'
import type { Database } from './connection.ts'

delete process.env.DATABASE_URL
const { LINK_CHUNK, LINK_LOOKBACK_DAYS, linkEarlierMatches } = await import('./index.ts')
const schema = await import('./schema/index.ts')

const NOW = new Date('2026-11-19T12:00:00Z')

function recordingDb(fail = false) {
    const statements: { sql: string; params: unknown[] }[] = []
    const db = drizzle(
        (sql, params) => {
            statements.push({ sql, params })
            if (fail) return Promise.reject(new Error('connection reset'))
            return Promise.resolve({ rows: [] })
        },
        { schema },
    )
    return { db: db as unknown as Database, statements }
}

afterEach(() => {
    ;(sharedLogger('match-history').error as unknown as { mockRestore?: () => void }).mockRestore?.()
})

describe('linkEarlierMatches', () => {
    test('links only unlinked rows of the given accounts inside the lookback window', async () => {
        const { db, statements } = recordingDb()

        await linkEarlierMatches(db, ['puuid-a', 'puuid-b'], NOW)

        expect(statements).toHaveLength(1)
        const [{ sql, params }] = statements as [{ sql: string; params: unknown[] }]
        expect(sql).toStartWith('update "summoners_match_info" set "summoner_id" = "summoners_match_info"."puuid"')
        expect(sql).toContain('"summoners_match_info"."summoner_id" is null')
        // Repeats the partial ghost-candidate index's predicate and bounds game_start_time, so
        // the update range-scans that index instead of the 12.7M-row table.
        expect(sql).toContain('"summoners_match_info"."puuid" is not null')
        expect(sql).toContain('"summoners_match_info"."game_start_time" > $')
        expect(sql).toContain('"summoners_match_info"."puuid" in ($')
        expect(params).toContain('puuid-a')
        expect(params).toContain('puuid-b')
        const since = new Date(NOW.getTime() - LINK_LOOKBACK_DAYS * 24 * 60 * 60 * 1000)
        expect(params).toContain(since.toISOString())
    })

    test('never relinks an account an admin deleted', async () => {
        const { db, statements } = recordingDb()

        await linkEarlierMatches(db, ['puuid-a'], NOW)

        expect(statements[0]!.sql).toContain(
            'not exists (select 1 from "deleted_summoners" where "deleted_summoners"."puuid" = "summoners_match_info"."puuid")',
        )
    })

    test('runs one bounded statement per chunk of accounts', async () => {
        const { db, statements } = recordingDb()
        const puuids = Array.from({ length: LINK_CHUNK * 2 + 1 }, (_, index) => `puuid-${index}`)

        await linkEarlierMatches(db, puuids, NOW)

        expect(statements).toHaveLength(3)
        expect(statements.flatMap((statement) => statement.params.filter((param) => String(param).startsWith('puuid-')))).toEqual(puuids)
    })

    test('does nothing for no accounts', async () => {
        const { db, statements } = recordingDb()
        await linkEarlierMatches(db, [], NOW)
        expect(statements).toHaveLength(0)
    })

    // The accounts are already stored when this runs, so a failed link must not fail the
    // caller's write or job; it is logged and the next chunk still runs.
    test('logs a failed chunk and carries on', async () => {
        const logged = spyOn(sharedLogger('match-history'), 'error').mockImplementation(() => {})
        const { db, statements } = recordingDb(true)

        await linkEarlierMatches(
            db,
            Array.from({ length: LINK_CHUNK + 1 }, (_, index) => `puuid-${index}`),
            NOW,
        )

        expect(statements).toHaveLength(2)
        expect(logged).toHaveBeenCalledTimes(2)
        // eslint-disable-next-line @typescript-eslint/no-unsafe-assignment -- bun-types types asymmetric matchers as any
        expect(logged).toHaveBeenCalledWith({ err: expect.any(Error), accounts: LINK_CHUNK }, 'linking earlier games failed')
    })
})
