import { describe, expect, test } from 'bun:test'

import { sortByMostRecentlyEnded } from './lol/match-ended-at.ts'

const build = (
    id: string,
    start: string,
    minutes: number,
    seconds: number
) => ({
    gameDurationMinutes: minutes,
    gameDurationSeconds: seconds,
    gameStartTime: start,
    id,
})

describe('sortByMostRecentlyEnded', () => {
    test('puts the build that ended last first, counting the duration', () => {
        const early = build('early', '2020-01-01T00:00:00Z', 10, 0)
        const longGame = build('long', '2019-12-31T23:00:00Z', 90, 0)
        const sorted = sortByMostRecentlyEnded([early, longGame])
        expect(sorted.map(item => item.id)).toEqual(['long', 'early'])
    })

    test('does not reorder the input array', () => {
        const input = [
            build('a', '2020-01-01T00:00:00Z', 1, 0),
            build('b', '2021-01-01T00:00:00Z', 1, 0),
        ]
        sortByMostRecentlyEnded(input)
        expect(input.map(item => item.id)).toEqual(['a', 'b'])
    })
})
