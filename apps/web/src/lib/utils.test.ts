import { describe, expect, test } from 'bun:test'

import { extractYoutubeId, formatRank } from './utils.ts'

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

describe('extractYoutubeId', () => {
    test('reads watch, short and shorts links', () => {
        expect(extractYoutubeId('https://www.youtube.com/watch?v=abc123&t=42s')).toBe('abc123')
        expect(extractYoutubeId('https://youtu.be/abc123?t=42')).toBe('abc123')
        expect(extractYoutubeId('https://www.youtube.com/shorts/abc123')).toBe('abc123')
    })

    test('returns null when there is no id', () => {
        expect(extractYoutubeId('https://youtu.be/')).toBeNull()
        expect(extractYoutubeId('not a url')).toBeNull()
    })
})
