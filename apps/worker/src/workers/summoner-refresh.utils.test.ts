import { describe, expect, test } from 'bun:test'
import type { RiotLeagueEntry } from '@prosbase/shared'
import { EMPTY_RESPONSES_BEFORE_UNRANKED, nextRankState } from './summoner-refresh.utils.ts'

const stored = { rank: 'CHALLENGER I', leaguePoints: 1200, wins: 300, losses: 250 }
const unranked = { rank: null, leaguePoints: 0, wins: 0, losses: 0 }
const soloQueue = { tier: 'GRANDMASTER', rank: 'I', leaguePoints: 640, wins: 310, losses: 262 } as RiotLeagueEntry

describe('nextRankState', () => {
    test('takes the rank Riot returned', () => {
        expect(nextRankState(stored, soloQueue, 0)).toEqual({ rank: 'GRANDMASTER I', leaguePoints: 640, wins: 310, losses: 262 })
    })

    test('a returned rank wins even after earlier empty answers', () => {
        expect(nextRankState(stored, soloQueue, EMPTY_RESPONSES_BEFORE_UNRANKED).rank).toBe('GRANDMASTER I')
    })

    // Regression: one empty league-v4 answer wrote rank=null, LP=0 over a real rank.
    test('keeps the stored rank while the empty answer has not repeated enough', () => {
        for (let streak = 0; streak < EMPTY_RESPONSES_BEFORE_UNRANKED; streak++) {
            expect(nextRankState(stored, undefined, streak)).toEqual(stored)
        }
    })

    test('clears the rank once the empty answer has repeated enough times in a row', () => {
        expect(nextRankState(stored, undefined, EMPTY_RESPONSES_BEFORE_UNRANKED)).toEqual(unranked)
        expect(nextRankState(stored, undefined, EMPTY_RESPONSES_BEFORE_UNRANKED + 4)).toEqual(unranked)
    })

    test('an account with no stored rank stays unranked without any streak', () => {
        expect(nextRankState({ ...unranked, wins: 3 }, undefined, 0)).toEqual(unranked)
    })
})
