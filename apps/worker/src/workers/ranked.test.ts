import { describe, expect, test } from 'bun:test'
import { findSoloQueue, rankLabel } from './ranked.ts'

const flex = { queueType: 'RANKED_FLEX_SR', tier: 'DIAMOND', rank: 'II' }
const solo = { queueType: 'RANKED_SOLO_5x5', tier: 'MASTER', rank: 'I' }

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
        expect(rankLabel({ tier: 'master', rank: 'I' })).toBe('MASTER I')
    })
})
