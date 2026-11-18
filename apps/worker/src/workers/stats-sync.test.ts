import { describe, expect, test } from 'bun:test'
import { computeSyncSince } from './stats-sync.ts'

const OVERLAP_DAYS = 3

describe('computeSyncSince', () => {
    test('empty table returns null: there is nothing to derive a window from', () => {
        expect(computeSyncSince(null)).toBeNull()
        expect(computeSyncSince(undefined)).toBeNull()
    })

    test('derives a bounded window from the newest stored row', () => {
        const since = computeSyncSince('2026-07-08 12:00:00')
        expect(since).toBe('2026-07-05 12:00:00')
    })

    test('overlaps by three days so late-corrected rows are re-fetched', () => {
        const newest = new Date('2026-08-03T00:00:00Z')
        const since = computeSyncSince(newest)!
        const gapDays = (newest.getTime() - new Date(`${since.replace(' ', 'T')}Z`).getTime()) / 86_400_000
        expect(gapDays).toBe(OVERLAP_DAYS)
    })

    // Regression: a partially backfilled table (earliest row after 2014) used to
    // return null, which forced an unbounded Cargo query that always 503s. The
    // sync then reported "Upserted up to 0 rows" on every run for weeks.
    test('a partially backfilled table still yields an incremental window', () => {
        expect(computeSyncSince('2026-07-08 12:00:00')).not.toBeNull()
    })

    test('accepts Date and string alike', () => {
        expect(computeSyncSince(new Date('2026-07-08T12:00:00Z'))).toBe(computeSyncSince('2026-07-08 12:00:00'))
    })

    test('unparseable input returns null rather than an invalid window', () => {
        expect(computeSyncSince('not-a-date')).toBeNull()
    })

    test('output is a Cargo-compatible timestamp with no T or Z', () => {
        const since = computeSyncSince('2026-07-08 12:00:00')!
        expect(since).toMatch(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/)
    })
})
