import { describe, expect, test } from 'bun:test'
import type { RiotLeagueEntry } from '@prosbase/shared'
import {
    EMPTY_RESPONSES_BEFORE_UNRANKED,
    IDENTITY_BATCH_SIZE,
    emptyStreakKey,
    failureStreakKey,
    findNameChanges,
    nextRankState,
    planBatch,
    summarisePass,
} from './summoner-refresh.utils.ts'
import type { RowOutcome } from './summoner-refresh.utils.ts'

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

describe('planBatch', () => {
    const now = Date.parse('2026-11-21T12:00:00Z')
    const hoursAgo = (hours: number) => new Date(now - hours * 60 * 60 * 1000)
    const row = (id: string, identityCheckedAt: Date | null) => ({ id, identityCheckedAt })

    test('refreshes a row that sits in both queues once', () => {
        const shared = row('shared', hoursAgo(1))

        const plan = planBatch({ rankBatch: [shared, row('rank-only', hoursAgo(1))], identityBatch: [shared] }, now)

        expect(plan.batch.map(({ id }) => id).sort()).toEqual(['rank-only', 'shared'])
        expect(plan.byId.get('shared')).toBe(shared)
    })

    // Every account comes due somewhere between three and six hours after its last check.
    test('checks the identity of rows never checked or checked longer ago than the window', () => {
        const plan = planBatch(
            { rankBatch: [row('never', null), row('old', hoursAgo(7)), row('fresh', hoursAgo(1))], identityBatch: [] },
            now,
        )

        expect([...plan.identityDue].sort()).toEqual(['never', 'old'])
    })

    test('gives the identity queue the checks first when more rows are due than the cap', () => {
        const rankBatch = Array.from({ length: IDENTITY_BATCH_SIZE }, (_, index) => row(`rank-${index}`, null))
        const identityBatch = [row('waiting-longest', null)]

        const plan = planBatch({ rankBatch, identityBatch }, now)

        expect(plan.identityDue.size).toBe(IDENTITY_BATCH_SIZE)
        expect(plan.identityDue.has('waiting-longest')).toBe(true)
        expect(plan.identityDue.has(`rank-${IDENTITY_BATCH_SIZE - 1}`)).toBe(false)
    })
})

describe('findNameChanges', () => {
    const before = new Map([
        ['renamed', { gameName: 'Old', tagLine: 'KR1' }],
        ['same', { gameName: 'Same', tagLine: 'KR1' }],
    ])

    test('logs a change only for saved rows whose Riot ID differs from the stored one', () => {
        const saved = [
            { id: 'renamed', gameName: 'New', tagLine: 'KR2' },
            { id: 'same', gameName: 'Same', tagLine: 'KR1' },
        ]

        expect(findNameChanges(saved, before)).toEqual([
            { summonerId: 'renamed', oldGameName: 'Old', oldTagLine: 'KR1', newGameName: 'New', newTagLine: 'KR2' },
        ])
    })
})

describe('summarisePass', () => {
    const refreshed = (puuid: string, emptyStreakSettled: boolean, identityChecked = false): RowOutcome => ({
        puuid,
        status: 'refreshed',
        row: { id: puuid, gameName: puuid, tagLine: 'KR1', region: 'KR' },
        identityChecked,
        emptyStreakSettled,
    })
    const failed = (puuid: string, stale: boolean): RowOutcome => ({ puuid, status: 'failed', stale })

    test('keeps the refreshed rows and counts identity checks and failures', () => {
        const pass = summarisePass([refreshed('a', true, true), refreshed('b', false), failed('c', false)])

        expect(pass.rows.map(({ id }) => id)).toEqual(['a', 'b'])
        expect(pass.identityChecks).toBe(1)
        expect(pass.failures).toBe(1)
    })

    test('stamps only the failures that gave up as stale', () => {
        expect(summarisePass([failed('retry', false), failed('gone', true)]).staleIds).toEqual(['gone'])
    })

    // A streak is cleared once its row has recovered or been given up on; a row still waiting
    // out an empty answer keeps counting.
    test('settles the failure streak of every refreshed or abandoned row and the empty streak of recovered rows', () => {
        const pass = summarisePass([
            refreshed('recovered', true),
            refreshed('still-empty', false),
            failed('retry', false),
            failed('gone', true),
        ])

        expect(pass.settledKeys.sort()).toEqual(
            [emptyStreakKey('recovered'), failureStreakKey('recovered'), failureStreakKey('still-empty'), failureStreakKey('gone')].sort(),
        )
    })
})
