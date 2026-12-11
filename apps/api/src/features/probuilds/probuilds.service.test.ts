import * as matchDb from '@prosbase/match-db'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'

import { NotFoundError } from '@/lib/errors.ts'
import { createLogger } from '@/logger.ts'
import {
    answerByTable,
    cacheRedis,
    database,
    type LogSpy,
    redis,
    whereParams,
} from '@/test/setup.ts'

import {
    getLatestMatchEnd,
    getPatchesByLastPlayed,
    getProbuildDetail,
    getProbuilds,
    patchExists,
} from './probuilds.service.ts'

const START = new Date('2026-11-01T12:00:00Z')

beforeEach(() => {
    database.reset()
    redis.entries.clear()
    cacheRedis.entries.clear()
})

describe('getProbuilds', () => {
    const row = (matchInfoId: number, gameStartTime: Date | null = START) => ({
        gameDurationMinutes: 30,
        gameDurationSeconds: 15,
        gameStartTime,
        gameVersion: '16.22.734.1234',
        matchId: `KR_${matchInfoId}`,
        matchInfoId,
    })

    test('pages newest first with a cursor from the last row shown', async () => {
        answerByTable({ summoners_match_info: () => [row(3), row(2), row(1)] })

        const page = await getProbuilds({ limit: 2 })

        expect(page.data.map(r => r.matchInfoId)).toEqual([3, 2])
        expect(page.meta).toMatchObject({
            hasNextPage: true,
            limit: 2,
            nextCursor: `${START.getTime()}_2`,
        })
    })

    test('the first page carries when its newest game ended and on which patch', async () => {
        answerByTable({ summoners_match_info: () => [row(1)] })

        const page = await getProbuilds({ limit: 20 })

        expect(page.meta.freshness).toEqual({
            patch: '16.22',
            updatedAt: new Date(
                START.getTime() + (30 * 60 + 15) * 1000
            ).toISOString(),
        })
    })

    test('later pages and empty pages carry no freshness', async () => {
        answerByTable({ summoners_match_info: () => [row(1)] })
        expect(
            (await getProbuilds({ cursor: `${START.getTime()}_9`, limit: 20 }))
                .meta.freshness
        ).toBeUndefined()

        answerByTable({ summoners_match_info: () => [] })
        expect((await getProbuilds({ limit: 20 })).meta).toEqual({
            hasNextPage: false,
            limit: 20,
            nextCursor: null,
        })
    })

    test('filters by role, region, patch, champion and rank tier and above', async () => {
        const asked = answerByTable({ summoners_match_info: () => [] })

        await getProbuilds({
            championId: 103,
            limit: 20,
            patch: '16.22',
            rank: 'grandmaster',
            region: 'kr',
            role: 'mid',
        })

        const params = whereParams(asked[0]!)

        expect(params).toEqual(
            expect.arrayContaining([
                'MIDDLE',
                'KR',
                '16.22',
                103,
                'GRANDMASTER',
                'CHALLENGER',
            ])
        )
        expect(params).not.toContain('MASTER')
    })

    test('an unknown rank tier does not filter', async () => {
        const asked = answerByTable({ summoners_match_info: () => [] })

        await getProbuilds({ limit: 20, rank: 'wood' })

        expect(whereParams(asked[0]!)).toEqual([])
    })
})

describe('getLatestMatchEnd', () => {
    test('is the end of the newest fetched game', async () => {
        answerByTable({
            summoners_match_list: () => [
                {
                    durationMinutes: 25,
                    durationSeconds: 30,
                    gameStartTime: START,
                },
            ],
        })

        expect(await getLatestMatchEnd()).toEqual(
            new Date(START.getTime() + 1_530_000)
        )
    })

    test('is null before any game has been fetched', async () => {
        answerByTable({ summoners_match_list: () => [] })

        expect(await getLatestMatchEnd()).toBeNull()
    })
})

describe('getPatchesByLastPlayed', () => {
    test('lists the patches as the database ordered them', async () => {
        answerByTable({
            execute: () => [{ patch: '16.22' }, { patch: '16.21' }],
        })

        expect(await getPatchesByLastPlayed()).toEqual(['16.22', '16.21'])
    })
})

describe('patchExists', () => {
    afterEach(() => {
        ;(cacheRedis.set as unknown as { mockRestore?(): void }).mockRestore?.()
    })

    test.each(['latest', '16', '16.22.1', '16.22; drop table', ''])(
        'rejects %p without asking the database',
        async patch => {
            answerByTable({})

            expect(await patchExists(patch)).toBe(false)
            expect(database.queries).toBe(0)
        }
    )

    test('a patch with games exists, and that is remembered for a day', async () => {
        const set = vi.spyOn(cacheRedis, 'set')
        answerByTable({ summoners_match_info: () => [{ patch: '16.22' }] })

        expect(await patchExists('16.22')).toBe(true)
        expect(await patchExists('16.22')).toBe(true)
        expect(database.queries).toBe(1)
        expect(set).toHaveBeenCalledWith('patch-exists:16.22', '1', 'EX', 86400)
    })

    test('a patch without games is checked again within minutes', async () => {
        const set = vi.spyOn(cacheRedis, 'set')
        answerByTable({ summoners_match_info: () => [] })

        expect(await patchExists('16.23')).toBe(false)

        const [, value, , ttl] = set.mock.calls[0] as unknown as [
            string,
            string,
            string,
            number,
        ]
        expect(value).toBe('0')
        expect(ttl).toBeLessThanOrEqual(600)
    })

    test('a remembered answer is used without asking the database', async () => {
        cacheRedis.entries.set('patch-exists:16.20', '0')
        answerByTable({})

        expect(await patchExists('16.20')).toBe(false)
        expect(database.queries).toBe(0)
    })
})

describe('getProbuildDetail', () => {
    const MATCH = {
        gameDurationMinutes: 31,
        gameDurationSeconds: 2,
        gameVersion: '16.22.1',
        id: 50,
        matchId: 'KR_1',
    }
    const participant = (
        id: number,
        teamId: number,
        teamPosition: null | string
    ) => ({ championId: id, id, teamId, teamPosition })
    const PARTICIPANTS = [
        participant(1, 100, 'UTILITY'),
        participant(2, 100, 'TOP'),
        participant(3, 200, 'MIDDLE'),
        participant(4, 200, 'JUNGLE'),
        participant(5, 100, null),
    ]
    const TEAMS = [
        { baronKills: 1, teamId: 100, win: true },
        { baronKills: 0, teamId: 200, win: false },
    ]

    function timelines(find: () => Promise<unknown[]>) {
        const collection = { find: () => ({ toArray: find }) }
        return vi
            .spyOn(matchDb, 'getTimelineCollection')
            .mockImplementation(() => collection as never)
    }

    let errorLog: LogSpy
    beforeEach(() => {
        errorLog = vi.spyOn(createLogger('probuilds'), 'error')
    })
    afterEach(() => {
        errorLog.mockRestore()
        ;(
            matchDb.getTimelineCollection as unknown as { mockRestore?(): void }
        ).mockRestore?.()
    })

    test('an unknown match is not found', async () => {
        answerByTable({ matchList: () => undefined })

        await expect(getProbuildDetail('KR_404')).rejects.toThrow(
            new NotFoundError('Not found')
        )
    })

    test('splits the players into teams in lane order, with objectives and build timelines', async () => {
        answerByTable({
            matchList: () => MATCH,
            summoners_match_info: () => PARTICIPANTS,
            teams_match_info: () => TEAMS,
        })
        timelines(() =>
            Promise.resolve([
                {
                    events: {
                        item_purchases: [{ item_id: 1055, timestamp: 1000 }],
                        skill_level_ups: [{ skill_slot: 1, timestamp: 2000 }],
                    },
                    match_info_id: 2,
                },
            ])
        )

        const result = await getProbuildDetail('KR_1')

        expect(result.timelineFailed).toBe(false)
        const [blue, red] = result.detail.teams as [
            (typeof result.detail.teams)[number],
            (typeof result.detail.teams)[number],
        ]
        expect(blue).toMatchObject({
            objectives: { baronKills: 1 },
            teamId: 100,
            win: true,
        })
        expect(blue.players.map(p => p.id)).toEqual([2, 1, 5])
        expect(red.players.map(p => p.id)).toEqual([4, 3])
        expect(blue.players[0]!.timeline).toEqual({
            itemPurchases: [{ itemId: 1055, timestamp: 1000 }],
            skillLevelUps: [{ skillSlot: 1, timestamp: 2000 }],
        })
        expect(blue.players[1]!.timeline).toBeNull()
    })

    test('a timeline store failure still serves the match, flagged', async () => {
        answerByTable({
            matchList: () => MATCH,
            summoners_match_info: () => PARTICIPANTS,
            teams_match_info: () => TEAMS,
        })
        timelines(() => Promise.reject(new Error('MongoServerSelectionError')))

        const result = await getProbuildDetail('KR_1')

        expect(result.timelineFailed).toBe(true)
        expect(
            result.detail.teams
                .flatMap(t => t.players)
                .every(p => p.timeline === null)
        ).toBe(true)
        expect(errorLog).toHaveBeenCalled()
    })

    test('a match without stored players does not touch the timeline store', async () => {
        answerByTable({
            matchList: () => MATCH,
            summoners_match_info: () => [],
            teams_match_info: () => [],
        })
        const collection = timelines(() => Promise.resolve([]))

        const result = await getProbuildDetail('KR_1')

        expect(collection).not.toHaveBeenCalled()
        expect(result.timelineFailed).toBe(false)
        expect(result.detail.teams.map(t => t.players)).toEqual([[], []])
    })
})
