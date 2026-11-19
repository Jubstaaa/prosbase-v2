import { describe, expect, test } from 'bun:test'
import { RANK_TIERS, RANKS, tiersAtOrAbove } from './constants.ts'

describe('RANK_TIERS', () => {
    test('lists the tiers of RANKS from lowest to highest', () => {
        expect(RANK_TIERS).toEqual([
            'IRON',
            'BRONZE',
            'SILVER',
            'GOLD',
            'PLATINUM',
            'EMERALD',
            'DIAMOND',
            'MASTER',
            'GRANDMASTER',
            'CHALLENGER',
        ])
        expect(RANKS.at(-1)).toBe('CHALLENGER I')
    })
})

describe('tiersAtOrAbove', () => {
    test('returns the tier and every tier above it, in any case', () => {
        expect(tiersAtOrAbove('diamond')).toEqual(['DIAMOND', 'MASTER', 'GRANDMASTER', 'CHALLENGER'])
        expect(tiersAtOrAbove('CHALLENGER')).toEqual(['CHALLENGER'])
        expect(tiersAtOrAbove('Iron')).toEqual(RANK_TIERS)
    })

    test('is null for something that is not a tier', () => {
        expect(tiersAtOrAbove('WOOD')).toBeNull()
        expect(tiersAtOrAbove('')).toBeNull()
    })
})
