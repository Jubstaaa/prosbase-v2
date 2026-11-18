import { describe, expect, test } from 'bun:test'
import { matchInfo, matchList, summoners, teamMatchInfo } from '@prosbase/db'
import type { Database } from '@prosbase/db'
import type { RiotMatchParticipant, RiotMatchResponse, RiotMatchTeam, RiotMatchTimeline } from '@prosbase/types'
import { processMatch } from './match-process.ts'
import type { MatchProcessDeps } from './match-process.ts'

const MATCH_LIST_ID = 7
const MATCH_ID = 'KR_1'
const job = { data: { matchListId: MATCH_LIST_ID, matchId: MATCH_ID } }

type Row = Record<string, any>

// Stands in for Postgres with the two unique keys the handler leans on: an insert that
// repeats a key fails unless it was written with ON CONFLICT DO NOTHING.
function fakeDb(match: Row | null = { isFetchedMatchInfo: false, isFetchedMatchTimeline: false, gameVersion: null }) {
    const state = { match, participants: [] as Row[], teams: [] as Row[], failNextMatchUpdate: false }

    const uniqueKeys = new Map<unknown, { rows: Row[]; key: (row: Row) => string }>([
        [matchInfo, { rows: state.participants, key: (row) => `${row.matchListId}:${row.puuid}` }],
        [teamMatchInfo, { rows: state.teams, key: (row) => `${row.matchListId}:${row.teamId}` }],
    ])

    const db = {
        select: () => ({
            from: (table: unknown) => {
                const rows =
                    table === matchList
                        ? state.match
                            ? [state.match]
                            : []
                        : table === matchInfo
                          ? state.participants.map((row, index) => ({ id: index + 1, puuid: row.puuid }))
                          : []
                if (table !== matchList && table !== matchInfo && table !== summoners) throw new Error('unexpected select')
                const result = Promise.resolve(rows)
                const where = () => Object.assign(Promise.resolve(rows), { limit: () => result })
                return { where }
            },
        }),
        insert: (table: unknown) => ({
            values: (row: Row) => {
                const target = uniqueKeys.get(table)
                if (!target) throw new Error('unexpected insert')
                const exists = () => target.rows.some((stored) => target.key(stored) === target.key(row))

                return {
                    onConflictDoNothing: async () => {
                        if (!exists()) target.rows.push(row)
                    },
                    then: (resolve: () => void, reject: (error: Error) => void) => {
                        if (exists()) return reject(new Error('duplicate key value violates unique constraint'))
                        target.rows.push(row)
                        resolve()
                    },
                }
            },
        }),
        update: (table: unknown) => ({
            set: (values: Row) => ({
                where: async () => {
                    if (table !== matchList) throw new Error('unexpected update')
                    if (state.failNextMatchUpdate) {
                        state.failNextMatchUpdate = false
                        throw new Error('connection terminated')
                    }
                    Object.assign(state.match!, values)
                },
            }),
        }),
    }

    return { db: db as unknown as Database, state }
}

function participant(index: number): RiotMatchParticipant {
    return {
        puuid: `puuid-${index}`,
        riotIdGameName: `Player${index}`,
        riotIdTagline: 'KR1',
        championId: 100 + index,
        champLevel: 18,
        teamId: index < 5 ? 100 : 200,
        teamPosition: 'MIDDLE',
        kills: 4,
        deaths: index === 0 ? 0 : 2,
        assists: 6,
        item0: 1,
        item1: 2,
        item2: 3,
        item3: 4,
        item4: 5,
        item5: 6,
        item6: 7,
        goldEarned: 12000,
        totalMinionsKilled: 200,
        totalAllyJungleMinionsKilled: 4,
        totalEnemyJungleMinionsKilled: 2,
        totalDamageDealt: 150000,
        totalDamageDealtToChampions: 24000,
        totalDamageTaken: 18000,
        wardsKilled: 3,
        wardsPlaced: 9,
        visionScore: 21,
        doubleKills: 1,
        tripleKills: 0,
        quadraKills: 0,
        pentaKills: 0,
        summoner1Casts: 4,
        summoner2Casts: 3,
        summoner1Id: 4,
        summoner2Id: 14,
        perks: {
            statPerks: { defense: 5001, flex: 5008, offense: 5005 },
            styles: [
                { description: 'primaryStyle', style: 8100, selections: [{ perk: 8112 }, { perk: 8139 }, { perk: 8138 }, { perk: 8135 }] },
                { description: 'subStyle', style: 8300, selections: [{ perk: 8304 }, { perk: 8345 }] },
            ],
        },
        win: index < 5,
    }
}

function team(teamId: number): RiotMatchTeam {
    const objective = { first: false, kills: 1 }
    return {
        teamId,
        win: teamId === 100,
        bans: [
            { championId: 11, pickTurn: 2 },
            { championId: 10, pickTurn: 1 },
        ],
        objectives: {
            baron: objective,
            dragon: objective,
            tower: objective,
            inhibitor: objective,
            riftHerald: objective,
            horde: objective,
        },
    } as RiotMatchTeam
}

function matchResponse(gameDuration = 1800): RiotMatchResponse {
    return {
        metadata: { dataVersion: '2', matchId: MATCH_ID, participants: [] },
        info: {
            gameCreation: 1_760_000_000_000,
            gameDuration,
            gameId: 1,
            gameMode: 'CLASSIC',
            gameStartTimestamp: 1_760_000_000_000,
            gameVersion: '15.20.701.1234',
            queueId: 420,
            participants: Array.from({ length: 10 }, (_, index) => participant(index)),
            teams: [team(100), team(200)],
        },
    }
}

const timelineResponse: RiotMatchTimeline = {
    metadata: { matchId: MATCH_ID, participants: [] },
    info: {
        frameInterval: 60000,
        participants: Array.from({ length: 10 }, (_, index) => ({ participantId: index + 1, puuid: `puuid-${index}` })),
        frames: [
            {
                timestamp: 0,
                events: [
                    { type: 'ITEM_PURCHASED', timestamp: 1000, participantId: 1, itemId: 1055 },
                    { type: 'SKILL_LEVEL_UP', timestamp: 2000, participantId: 1, skillSlot: 1, levelUpType: 'NORMAL' },
                    { type: 'SKILL_LEVEL_UP', timestamp: 3000, participantId: 1, skillSlot: 4, levelUpType: 'EVOLVE' },
                ],
            },
        ],
    },
}

function setup(match?: Row | null) {
    const { db, state } = fakeDb(match)
    const calls = { match: 0, timeline: 0 }
    const timelineWrites: any[] = []

    const deps: MatchProcessDeps = {
        db,
        getMatchById: async () => {
            calls.match++
            return matchResponse()
        },
        getMatchTimeline: async () => {
            calls.timeline++
            return timelineResponse
        },
        getTimelineCollection: () => ({
            bulkWrite: async (operations: any) => {
                timelineWrites.push(...operations)
                return {} as any
            },
        }),
    }

    return { deps, state, calls, timelineWrites }
}

describe('processMatch', () => {
    test('stores one row per participant and team, then marks the match fetched', async () => {
        const { deps, state } = setup()

        await processMatch(job, deps)

        expect(state.participants).toHaveLength(10)
        expect(state.teams).toHaveLength(2)
        expect(state.match).toMatchObject({
            isFetchedMatchInfo: true,
            isFetchedMatchTimeline: true,
            gameVersion: '15.20.701.1234',
            gameDurationMinutes: 30,
            gameDurationSeconds: 0,
        })
        expect(state.participants[0]).toMatchObject({
            matchListId: MATCH_LIST_ID,
            puuid: 'puuid-0',
            kda: 10,
            patch: '15.20',
            summonerId: null,
        })
        expect(state.teams[0]).toMatchObject({ ban1: 10, ban2: 11, ban3: null })
    })

    // Regression (3c88b03): a job that died after inserting participants used to leave
    // rows behind that its retry then duplicated or tripped over.
    test('a retry after the job died before the fetched flag leaves one row per participant', async () => {
        const { deps, state } = setup()
        state.failNextMatchUpdate = true

        await expect(processMatch(job, deps)).rejects.toThrow('connection terminated')
        expect(state.participants).toHaveLength(10)
        expect(state.match!.isFetchedMatchInfo).toBe(false)

        await processMatch(job, deps)

        expect(state.participants).toHaveLength(10)
        expect(state.teams).toHaveLength(2)
        expect(state.match!.isFetchedMatchInfo).toBe(true)
        expect(state.match!.isFetchedMatchTimeline).toBe(true)
    })

    test('a remake is marked fetched and stores no participants or timeline', async () => {
        const { deps, state, calls } = setup()
        deps.getMatchById = async () => matchResponse(120)

        await processMatch(job, deps)

        expect(state.participants).toHaveLength(0)
        expect(state.teams).toHaveLength(0)
        expect(state.match).toMatchObject({ isFetchedMatchInfo: true, isFetchedMatchTimeline: true })
        expect(calls.timeline).toBe(0)
    })

    test('a Riot failure fails the job and leaves the fetched flag unset so the sweep retries', async () => {
        const { deps, state } = setup()
        deps.getMatchById = async () => {
            throw new Error('Request failed with status code 503')
        }

        await expect(processMatch(job, deps)).rejects.toThrow('503')

        expect(state.participants).toHaveLength(0)
        expect(state.match).toMatchObject({ isFetchedMatchInfo: false, isFetchedMatchTimeline: false })
    })

    test('a timeline failure keeps the saved info and leaves only the timeline flag unset', async () => {
        const { deps, state } = setup()
        deps.getMatchTimeline = async () => {
            throw new Error('API timeout after 15000ms')
        }

        await processMatch(job, deps)

        expect(state.participants).toHaveLength(10)
        expect(state.match).toMatchObject({ isFetchedMatchInfo: true, isFetchedMatchTimeline: false })
    })

    test('a job re-queued only for its timeline does not fetch the match again', async () => {
        const { deps, state, calls } = setup({ isFetchedMatchInfo: true, isFetchedMatchTimeline: false, gameVersion: '15.20.701.1234' })

        await processMatch(job, deps)

        expect(calls).toEqual({ match: 0, timeline: 1 })
        expect(state.match!.isFetchedMatchTimeline).toBe(true)
    })

    test('a match that is already fully fetched, or no longer exists, costs no Riot call', async () => {
        const fetched = setup({ isFetchedMatchInfo: true, isFetchedMatchTimeline: true, gameVersion: null })
        const missing = setup(null)

        await processMatch(job, fetched.deps)
        await processMatch(job, missing.deps)

        expect(fetched.calls).toEqual({ match: 0, timeline: 0 })
        expect(missing.calls).toEqual({ match: 0, timeline: 0 })
    })

    test('timeline documents are upserts keyed on the participant row, so a retry cannot duplicate them', async () => {
        const { deps, timelineWrites } = setup()

        await processMatch(job, deps)

        expect(timelineWrites).toHaveLength(10)
        const first = timelineWrites[0].updateOne
        expect(first.upsert).toBe(true)
        expect(first.filter).toEqual({ match_info_id: 1 })
        expect(Object.keys(first.update)).toEqual(['$setOnInsert'])
        expect(first.update.$setOnInsert).toMatchObject({
            match_id: MATCH_ID,
            match_list_id: MATCH_LIST_ID,
            patch: '15.20',
            events: {
                item_purchases: [{ item_id: 1055, timestamp: 1000 }],
                skill_level_ups: [{ skill_slot: 1, timestamp: 2000 }],
            },
        })
    })

    test('rejects a match id from an unknown platform before touching the database', async () => {
        const { deps, calls } = setup()

        await expect(processMatch({ data: { matchListId: 1, matchId: 'XX9_1' } }, deps)).rejects.toThrow('Unknown platform')
        expect(calls.match).toBe(0)
    })
})
