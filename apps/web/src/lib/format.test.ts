import { describe, expect, test } from 'bun:test'

import {
    formatDateTime,
    formatDuration,
    formatNumber,
    formatPercent,
    formatRank,
    roleLabel,
    timeAgo,
    winRate,
} from './format.ts'

describe('formatNumber', () => {
    test('keeps numbers under a thousand as they are', () => {
        expect(formatNumber(0)).toBe('0')
        expect(formatNumber(999)).toBe('999')
    })

    test('compacts thousands and millions with one decimal at most', () => {
        expect(formatNumber(1000)).toBe('1K')
        expect(formatNumber(1500)).toBe('1.5K')
        expect(formatNumber(12_345)).toBe('12.3K')
        expect(formatNumber(2_500_000)).toBe('2.5M')
    })
})

describe('roleLabel', () => {
    test('names the Riot roles and passes unknown ones through', () => {
        expect(roleLabel('utility')).toBe('Support')
        expect(roleLabel('BOTTOM')).toBe('ADC')
        expect(roleLabel('constructor')).toBe('constructor')
    })
})

describe('formatPercent', () => {
    test('reads a ratio as a whole percentage by default', () => {
        expect(formatPercent(0.5)).toBe('50%')
        expect(formatPercent(0.666)).toBe('67%')
        expect(formatPercent(0)).toBe('0%')
    })

    test('keeps up to the requested decimals and drops a trailing zero', () => {
        expect(formatPercent(0.5234, 1)).toBe('52.3%')
        expect(formatPercent(0.52, 1)).toBe('52%')
    })
})

describe('winRate', () => {
    test('is the share of games won', () => {
        expect(winRate(2, 1)).toBe('67%')
        expect(winRate(523, 477, 1)).toBe('52.3%')
    })

    test('is 0% before any game is played', () => {
        expect(winRate(0, 0)).toBe('0%')
    })
})

describe('timeAgo', () => {
    const now = new Date('2026-11-19T12:00:00Z')
    const ago = (seconds: number) =>
        timeAgo(new Date(now.getTime() - seconds * 1000), now)

    test('reads "just now" for the first minute', () => {
        expect(ago(0)).toBe('just now')
        expect(ago(59)).toBe('just now')
    })

    test('counts whole minutes, hours and days in the short form', () => {
        expect(ago(60)).toBe('1m ago')
        expect(ago(59 * 60 + 59)).toBe('59m ago')
        expect(ago(3600)).toBe('1h ago')
        expect(ago(23 * 3600 + 3599)).toBe('23h ago')
        expect(ago(86400)).toBe('1d ago')
        expect(ago(6 * 86400 + 86399)).toBe('6d ago')
    })

    test('falls back to the date after a week', () => {
        const then = new Date(now.getTime() - 7 * 86400 * 1000)
        expect(timeAgo(then, now)).toBe(then.toLocaleDateString())
    })

    test('accepts an ISO string', () => {
        expect(timeAgo('2026-11-19T11:55:00Z', now)).toBe('5m ago')
    })
})

describe('formatDuration', () => {
    test('shows minutes and zero-padded seconds', () => {
        expect(formatDuration(0)).toBe('0:00')
        expect(formatDuration(65)).toBe('1:05')
        expect(formatDuration(32 * 60 + 9)).toBe('32:09')
    })

    test('keeps counting minutes past the hour, as a game clock does', () => {
        expect(formatDuration(75 * 60)).toBe('75:00')
    })
})

describe('formatDateTime', () => {
    test('formats a date and time in US English', () => {
        const value = new Date(2026, 10, 19, 14, 5)
        expect(formatDateTime(value)).toBe(
            value.toLocaleDateString('en-US', {
                day: 'numeric',
                hour: '2-digit',
                minute: '2-digit',
                month: 'short',
                year: 'numeric',
            })
        )
    })

    test('accepts an ISO string and a timestamp', () => {
        const value = new Date(2026, 10, 19, 14, 5)
        expect(formatDateTime(value.toISOString())).toBe(formatDateTime(value))
        expect(formatDateTime(value.getTime())).toBe(formatDateTime(value))
    })
})

describe('formatRank', () => {
    test('drops the placeholder division of apex tiers', () => {
        expect(formatRank('CHALLENGER I')).toBe('Challenger')
        expect(formatRank('GRANDMASTER I')).toBe('Grandmaster')
        expect(formatRank('MASTER I')).toBe('Master')
    })

    test('keeps the division below Master', () => {
        expect(formatRank('DIAMOND II')).toBe('Diamond II')
        expect(formatRank('EMERALD IV')).toBe('Emerald IV')
    })

    test('handles missing ranks', () => {
        expect(formatRank(null)).toBe('Unranked')
    })
})
