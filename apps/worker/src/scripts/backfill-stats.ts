import { db, scoreboardPlayers } from '@prosbase/db'
import { sql } from 'drizzle-orm'
import { runStatsSync } from '../leaguepedia/stats-sync.ts'

// Leaguepedia's Cargo endpoint answers 503 for an unbounded
// ScoreboardPlayers+ScoreboardGames+Players query, so history can only be pulled
// in bounded slices. Quarterly slices keep each request well inside Cargo's
// budget while staying few enough to finish in one run.
const EARLIEST_YEAR = 2013
const SLICE_MONTHS = 3

function pad(value: number): string {
    return String(value).padStart(2, '0')
}

function boundary(year: number, month: number): string {
    return `${year}-${pad(month)}-01 00:00:00`
}

export function buildSlices(fromYear: number, until: Date): { since: string; until: string }[] {
    const slices: { since: string; until: string }[] = []
    const endYear = until.getUTCFullYear()
    const endMonth = until.getUTCMonth() + 1

    for (let year = fromYear; year <= endYear; year++) {
        for (let month = 1; month <= 12; month += SLICE_MONTHS) {
            if (year === endYear && month > endMonth) break
            const nextMonth = month + SLICE_MONTHS
            const nextYear = nextMonth > 12 ? year + 1 : year
            slices.push({
                since: boundary(year, month),
                until: boundary(nextYear, nextMonth > 12 ? nextMonth - 12 : nextMonth),
            })
        }
    }

    return slices
}

async function currentRange() {
    const [row] = await db
        .select({
            min: sql<string | null>`min(${scoreboardPlayers.playedAt})`,
            max: sql<string | null>`max(${scoreboardPlayers.playedAt})`,
            count: sql<number>`count(*)::int`,
        })
        .from(scoreboardPlayers)
    return row
}

async function main() {
    const before = await currentRange()
    console.log(`[backfill] before: ${before?.count ?? 0} rows, ${before?.min ?? '-'} .. ${before?.max ?? '-'}`)

    // Only fill what is missing: stop where the stored history already begins.
    const stopAt = before?.min ? new Date(before.min) : new Date()
    const slices = buildSlices(EARLIEST_YEAR, stopAt)
    console.log(`[backfill] ${slices.length} slices from ${EARLIEST_YEAR} up to ${stopAt.toISOString().slice(0, 10)}`)

    let index = 0
    for (const slice of slices) {
        index++
        console.log(`[backfill] (${index}/${slices.length}) ${slice.since} -> ${slice.until}`)
        try {
            await runStatsSync(slice.since, slice.until)
        } catch (err) {
            // A failed slice must not abort the rest; it can be re-run later.
            console.error(`[backfill] slice failed: ${slice.since} -> ${slice.until}`)
            console.error(err instanceof Error ? err.stack || err.message : err)
        }
    }

    const after = await currentRange()
    console.log(`[backfill] after: ${after?.count ?? 0} rows, ${after?.min ?? '-'} .. ${after?.max ?? '-'}`)
    console.log(`[backfill] added ${(after?.count ?? 0) - (before?.count ?? 0)} rows`)
    process.exit(0)
}

// Guarded so importing this module for its slice logic (tests) does not start a
// backfill and try to open a database connection.
if (import.meta.main) {
    main().catch((err: unknown) => {
        console.error(err instanceof Error ? err.stack || err.message : err)
        process.exit(1)
    })
}
