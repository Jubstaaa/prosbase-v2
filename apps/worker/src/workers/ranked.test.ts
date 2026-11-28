import { describe, expect, test } from 'bun:test'

import { findSoloQueue, rankLabel } from './ranked.ts'

const flex = { queueType: 'RANKED_FLEX_SR', rank: 'II', tier: 'DIAMOND' }
const solo = { queueType: 'RANKED_SOLO_5x5', rank: 'I', tier: 'MASTER' }

describe('findSoloQueue', () => {
    test('picks the solo queue entry whatever its position', () => {
        expect(findSoloQueue([flex, solo])).toBe(solo)
    })

    test('finds nothing for an account ranked only in flex', () => {
        expect(findSoloQueue([flex])).toBeUndefined()
    })
})

describe('rankLabel', () => {
    test('joins tier and division the way summoners.rank stores them', () => {
        expect(rankLabel(solo)).toBe('MASTER I')
    })

    test('upper-cases the tier, as summoners.rank and the rank order expect', () => {
        expect(rankLabel({ rank: 'I', tier: 'master' })).toBe('MASTER I')
    })
})
