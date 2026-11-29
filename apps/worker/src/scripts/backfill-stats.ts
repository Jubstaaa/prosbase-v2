import { db, scoreboardPlayers } from '@prosbase/db'
import { sql } from 'drizzle-orm'

import { runStatsSync } from '../leaguepedia/stats-sync.ts'

const EARLIEST_YEAR = 2013
const SLICE_MONTHS = 3

type Range = Awaited<ReturnType<typeof currentRange>>

export function buildSlices(
    fromYear: number,
    until: Date
): { since: string; until: string }[] {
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
                until: boundary(
                    nextYear,
                    nextMonth > 12 ? nextMonth - 12 : nextMonth
                ),
            })
        }
    }

    return slices
}

function boundary(year: number, month: number): string {
    return `${year}-${pad(month)}-01 00:00:00`
}

async function currentRange() {
    const [row] = await db
        .select({
            count: sql<number>`count(*)::int`,
            max: sql<null | string>`max(${scoreboardPlayers.playedAt})`,
            min: sql<null | string>`min(${scoreboardPlayers.playedAt})`,
        })
        .from(scoreboardPlayers)
    return row
}

function describeError(err: unknown) {
    return err instanceof Error ? err.stack || err.message : err
}

function describeRange(range: Range) {
    return `${range?.count ?? 0} rows, ${range?.min ?? '-'} .. ${range?.max ?? '-'}`
}

async function main() {
    const before = await currentRange()
    console.log(`[backfill] before: ${describeRange(before)}`)

    const stopAt = before?.min ? new Date(before.min) : new Date()
    const slices = buildSlices(EARLIEST_YEAR, stopAt)
    console.log(
        `[backfill] ${slices.length} slices from ${EARLIEST_YEAR} up to ${stopAt.toISOString().slice(0, 10)}`
    )
    await runSlices(slices)

    const after = await currentRange()
    console.log(`[backfill] after: ${describeRange(after)}`)
    console.log(
        `[backfill] added ${(after?.count ?? 0) - (before?.count ?? 0)} rows`
    )
    process.exit(0)
}

function pad(value: number): string {
    return String(value).padStart(2, '0')
}

async function runSlices(slices: { since: string; until: string }[]) {
    for (const [i, slice] of slices.entries()) {
        console.log(
            `[backfill] (${i + 1}/${slices.length}) ${slice.since} -> ${slice.until}`
        )
        try {
            await runStatsSync(slice.since, slice.until)
        } catch (err) {
            console.error(
                `[backfill] slice failed: ${slice.since} -> ${slice.until}`
            )
            console.error(describeError(err))
        }
    }
}

if (import.meta.main) {
    main().catch((err: unknown) => {
        console.error(describeError(err))
        process.exit(1)
    })
}
