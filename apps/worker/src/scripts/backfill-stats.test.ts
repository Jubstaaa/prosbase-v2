import { describe, expect, test } from 'bun:test'

import { buildSlices } from './backfill-stats.ts'

describe('buildSlices', () => {
    test('covers a single year in four quarterly slices', () => {
        const slices = buildSlices(2013, new Date('2013-12-31T00:00:00Z'))
        expect(slices).toEqual([
            { since: '2013-01-01 00:00:00', until: '2013-04-01 00:00:00' },
            { since: '2013-04-01 00:00:00', until: '2013-07-01 00:00:00' },
            { since: '2013-07-01 00:00:00', until: '2013-10-01 00:00:00' },
            { since: '2013-10-01 00:00:00', until: '2014-01-01 00:00:00' },
        ])
    })

    test('slices are contiguous with no gap or overlap', () => {
        const slices = buildSlices(2013, new Date('2024-01-01T00:00:00Z'))
        for (let i = 1; i < slices.length; i++) {
            expect(slices[i]!.since).toBe(slices[i - 1]!.until)
        }
    })

    test('rolls the year over correctly at the Q4 boundary', () => {
        const slices = buildSlices(2013, new Date('2014-06-01T00:00:00Z'))
        const q4 = slices.find(s => s.since === '2013-10-01 00:00:00')
        expect(q4!.until).toBe('2014-01-01 00:00:00')
    })

    test('stops at the year of the boundary date', () => {
        const slices = buildSlices(2013, new Date('2024-01-15T00:00:00Z'))
        expect(slices[0]!.since).toBe('2013-01-01 00:00:00')

        expect(slices).toHaveLength(11 * 4 + 1)
        expect(slices.at(-1)).toEqual({
            since: '2024-01-01 00:00:00',
            until: '2024-04-01 00:00:00',
        })
    })

    test('emits nothing beyond the boundary month', () => {
        const slices = buildSlices(2013, new Date('2024-01-15T00:00:00Z'))
        expect(slices.every(s => s.since < '2024-02-01 00:00:00')).toBe(true)
    })

    test('produces zero-padded, Cargo-compatible timestamps', () => {
        for (const slice of buildSlices(
            2013,
            new Date('2014-01-01T00:00:00Z')
        )) {
            expect(slice.since).toMatch(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/)
            expect(slice.until).toMatch(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/)
        }
    })
})
