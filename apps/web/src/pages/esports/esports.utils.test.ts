import { afterAll, beforeAll, describe, expect, test } from 'bun:test'
import type { EsportsEvent } from '@prosbase/shared'

import { groupByDay } from './esports.utils.ts'

const LONDON = 'Europe/London'

function event(startTime: string) {
    return { startTime } as EsportsEvent
}

function labels(startTimes: string[], now: string) {
    return groupByDay(startTimes.map(event), new Date(now), LONDON).map((group) => [group.key, group.label])
}

describe('groupByDay', () => {
    // The process zone matches the one passed in, so local-clock Date arithmetic is exercised
    // across the DST change too, whatever zone the machine running the tests is in.
    const systemTimeZone = process.env.TZ
    beforeAll(() => {
        process.env.TZ = LONDON
    })
    afterAll(() => {
        if (systemTimeZone === undefined) delete process.env.TZ
        else process.env.TZ = systemTimeZone
    })

    test('labels the next calendar day Tomorrow on the night clocks go forward', () => {
        // 28 March 2026, 23:30 in London; the next day is only 23 hours long.
        const groups = labels(['2026-03-28T20:00:00Z', '2026-03-29T12:00:00Z', '2026-03-30T12:00:00Z'], '2026-03-28T23:30:00Z')

        expect(groups).toEqual([
            ['2026-03-28', 'Today'],
            ['2026-03-29', 'Tomorrow'],
            ['2026-03-30', 'Monday, Mar 30'],
        ])
    })

    test('labels the previous calendar day Yesterday late on the night clocks go back', () => {
        // 25 October 2026, 23:30 in London; that day is 25 hours long.
        const groups = labels(['2026-10-24T12:00:00Z', '2026-10-25T12:00:00Z'], '2026-10-25T23:30:00Z')

        expect(groups).toEqual([
            ['2026-10-24', 'Yesterday'],
            ['2026-10-25', 'Today'],
        ])
    })

    test('groups by the viewer time zone, not UTC', () => {
        const groups = labels(['2026-07-01T23:30:00Z'], '2026-07-01T12:00:00Z')

        expect(groups).toEqual([['2026-07-02', 'Tomorrow']])
    })
})
