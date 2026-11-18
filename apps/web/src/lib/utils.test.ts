import { describe, expect, test } from 'bun:test'

import { formatRank } from './utils.ts'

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
