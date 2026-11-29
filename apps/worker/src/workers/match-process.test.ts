import type { Database } from '@prosbase/db'
import type {
    RiotMatchParticipant,
    RiotMatchResponse,
    RiotMatchTeam,
    RiotMatchTimeline,
} from '@prosbase/shared/api'
import type { SQL } from 'drizzle-orm'

import { matchInfo, matchList, summoners, teamMatchInfo } from '@prosbase/db'
import { RiotResponseError } from '@prosbase/riot-api'
import { UnrecoverableError } from 'bullmq'
import { describe, expect, test } from 'bun:test'
import { PgDialect } from 'drizzle-orm/pg-core'

import type { MatchProcessDeps } from './match-process.ts'

import { PARTICIPANT_CONFLICT, processMatch } from './match-process.ts'

const MATCH_LIST_ID = 7
const MATCH_ID = 'KR_1'
const job = { data: { matchId: MATCH_ID, matchListId: MATCH_LIST_ID } }

type Row = Record<string, unknown>
type TimelineCollection = ReturnType<MatchProcessDeps['getTimelineCollection']>
type TimelineWrite = Parameters<TimelineCollection['bulkWrite']>[0][number]

function upsertOf(write: TimelineWrite | undefined) {
    if (!write || !('updateOne' in write))
        throw new Error('expected an updateOne write')
    return write.updateOne
}

const dialect = new PgDialect()
const TABLE_NAMES = new Map<unknown, string>([
    [matchInfo, 'match_info'],
    [matchList, 'match_list'],
    [summoners, 'summoners'],
    [teamMatchInfo, 'team_match_info'],
])

function fakeDb(
    match: null | Row = {
        gameVersion: null,
        isFetchedMatchInfo: false,
        isFetchedMatchTimeline: false,
    }
) {
    const state = {
        failNextMatchUpdate: false,
        match,
        participantConflict: undefined as unknown,
        participants: [] as Row[],
        statements: [] as string[],
        summoners: [] as string[],
        teams: [] as Row[],
    }

    const uniqueKeys = new Map<
        unknown,
        { key: (row: Row) => null | string; rows: Row[] }
    >([
        [
            matchInfo,
            {
                key: row =>
                    row.puuid === 'BOT'
                        ? null
                        : JSON.stringify([row.matchListId, row.puuid]),
                rows: state.participants,
            },
        ],
        [
            teamMatchInfo,
            {
                key: row => JSON.stringify([row.matchListId, row.teamId]),
                rows: state.teams,
            },
        ],
    ])

    function statement<T>(label: string, run: () => T) {
        let result: Promise<T> | undefined
        const execute = () => {
            if (!result) {
                state.statements.push(label)
                result = new Promise<T>(resolve => resolve(run()))
            }
            return result
        }
        return {
            then: (
                resolve: (value: T) => unknown,
                reject: (error: Error) => unknown
            ) => execute().then(resolve, reject),
        }
    }

    const db = {
        insert: (table: unknown) => ({
            values: (input: Row | Row[]) => {
                const target = uniqueKeys.get(table)
                if (!target) throw new Error('unexpected insert')
                const rows = Array.isArray(input) ? input : [input]
                const label = `insert ${TABLE_NAMES.get(table)} x${rows.length}`

                const write = (skipConflicts: boolean) => {
                    const written: Row[] = []
                    for (const row of rows) {
                        const key = target.key(row)
                        if (
                            key !== null &&
                            target.rows.some(
                                stored => target.key(stored) === key
                            )
                        ) {
                            if (skipConflicts) continue
                            throw new Error(
                                'duplicate key value violates unique constraint'
                            )
                        }
                        const stored = { ...row, id: target.rows.length + 1 }
                        target.rows.push(stored)
                        written.push(stored)
                    }
                    return written
                }

                const plainInsert = statement(label, () => {
                    write(false)
                })
                return Object.assign(plainInsert, {
                    onConflictDoNothing: (config?: unknown) => {
                        if (table === matchInfo)
                            state.participantConflict = config
                        return Object.assign(
                            statement(label, () => {
                                write(true)
                            }),
                            {
                                returning: () =>
                                    statement(`${label} returning`, () =>
                                        write(true).map(row => ({
                                            id: row.id,
                                            puuid: row.puuid,
                                        }))
                                    ),
                            }
                        )
                    },
                })
            },
        }),
        select: () => ({
            from: (table: unknown) => {
                if (!TABLE_NAMES.has(table) || table === teamMatchInfo)
                    throw new Error('unexpected select')
                const rowsFor = (condition: unknown) => {
                    if (table === matchList)
                        return state.match ? [state.match] : []
                    if (table === matchInfo)
                        return state.participants.map(row => ({
                            id: row.id,
                            puuid: row.puuid,
                        }))
                    const params = dialect.sqlToQuery(condition as SQL).params
                    return state.summoners
                        .filter(id => params.includes(id))
                        .map(id => ({ id }))
                }
                const label = `select ${TABLE_NAMES.get(table)}`
                return {
                    where: (condition: unknown) =>
                        Object.assign(
                            statement(label, () => rowsFor(condition)),
                            {
                                limit: () =>
                                    statement(label, () => rowsFor(condition)),
                            }
                        ),
                }
            },
        }),
        transaction: async <T>(work: (tx: unknown) => Promise<T>) => {
            const snapshot = {
                match: state.match && { ...state.match },
                participants: [...state.participants],
                teams: [...state.teams],
            }
            state.statements.push('begin')
            try {
                const result = await work(db)
                state.statements.push('commit')
                return result
            } catch (error) {
                state.statements.push('rollback')
                state.participants.splice(
                    0,
                    state.participants.length,
                    ...snapshot.participants
                )
                state.teams.splice(0, state.teams.length, ...snapshot.teams)
                if (state.match && snapshot.match) {
                    for (const key of Object.keys(state.match))
                        Reflect.deleteProperty(state.match, key)
                    Object.assign(state.match, snapshot.match)
                }
                throw error
            }
        },
        update: (table: unknown) => ({
            set: (values: Row) => ({
                where: () =>
                    statement(`update ${TABLE_NAMES.get(table)}`, () => {
                        if (table !== matchList)
                            throw new Error('unexpected update')
                        if (state.failNextMatchUpdate) {
                            state.failNextMatchUpdate = false
                            throw new Error('connection terminated')
                        }
                        Object.assign(state.match!, values)
                    }),
            }),
        }),
    }

    return { db: db as unknown as Database, state }
}

function matchResponse(gameDuration = 1800): RiotMatchResponse {
    return {
        info: {
            gameCreation: 1_760_000_000_000,
            gameDuration,
            gameId: 1,
            gameMode: 'CLASSIC',
            gameStartTimestamp: 1_760_000_000_000,
            gameVersion: '15.20.701.1234',
            participants: Array.from({ length: 10 }, (_, index) =>
                participant(index)
            ),
            queueId: 420,
            teams: [team(100), team(200)],
        },
        metadata: { dataVersion: '2', matchId: MATCH_ID, participants: [] },
    }
}

function participant(index: number): RiotMatchParticipant {
    return {
        assists: 6,
        championId: 100 + index,
        champLevel: 18,
        deaths: index === 0 ? 0 : 2,
        doubleKills: 1,
        goldEarned: 12000,
        item0: 1,
        item1: 2,
        item2: 3,
        item3: 4,
        item4: 5,
        item5: 6,
        item6: 7,
        kills: 4,
        pentaKills: 0,
        perks: {
            statPerks: { defense: 5001, flex: 5008, offense: 5005 },
            styles: [
                {
                    description: 'primaryStyle',
                    selections: [
                        { perk: 8112 },
                        { perk: 8139 },
                        { perk: 8138 },
                        { perk: 8135 },
                    ],
                    style: 8100,
                },
                {
                    description: 'subStyle',
                    selections: [{ perk: 8304 }, { perk: 8345 }],
                    style: 8300,
                },
            ],
        },
        puuid: `puuid-${index}`,
        quadraKills: 0,
        riotIdGameName: `Player${index}`,
        riotIdTagline: 'KR1',
        summoner1Casts: 4,
        summoner1Id: 4,
        summoner2Casts: 3,
        summoner2Id: 14,
        teamId: index < 5 ? 100 : 200,
        teamPosition: 'MIDDLE',
        totalAllyJungleMinionsKilled: 4,
        totalDamageDealt: 150000,
        totalDamageDealtToChampions: 24000,
        totalDamageTaken: 18000,
        totalEnemyJungleMinionsKilled: 2,
        totalMinionsKilled: 200,
        tripleKills: 0,
        visionScore: 21,
        wardsKilled: 3,
        wardsPlaced: 9,
        win: index < 5,
    }
}

function team(teamId: number): RiotMatchTeam {
    const objective = { first: false, kills: 1 }
    return {
        bans: [
            { championId: 11, pickTurn: 2 },
            { championId: 10, pickTurn: 1 },
        ],
        objectives: {
            baron: objective,
            dragon: objective,
            horde: objective,
            inhibitor: objective,
            riftHerald: objective,
            tower: objective,
        },
        teamId,
        win: teamId === 100,
    }
}

const timelineResponse: RiotMatchTimeline = {
    info: {
        frameInterval: 60000,
        frames: [
            {
                events: [
                    {
                        itemId: 1055,
                        participantId: 1,
                        timestamp: 1000,
                        type: 'ITEM_PURCHASED',
                    },
                    {
                        levelUpType: 'NORMAL',
                        participantId: 1,
                        skillSlot: 1,
                        timestamp: 2000,
                        type: 'SKILL_LEVEL_UP',
                    },
                    {
                        levelUpType: 'EVOLVE',
                        participantId: 1,
                        skillSlot: 4,
                        timestamp: 3000,
                        type: 'SKILL_LEVEL_UP',
                    },
                ],
                timestamp: 0,
            },
        ],
        participants: Array.from({ length: 10 }, (_, index) => ({
            participantId: index + 1,
            puuid: `puuid-${index}`,
        })),
    },
    metadata: { matchId: MATCH_ID, participants: [] },
}

function setup(match?: null | Row) {
    const { db, state } = fakeDb(match)
    const calls = { match: 0, timeline: 0 }
    const timelineWrites: TimelineWrite[] = []

    const deps: MatchProcessDeps = {
        db,
        getMatchById: () => {
            calls.match++
            return Promise.resolve(matchResponse())
        },
        getMatchTimeline: () => {
            calls.timeline++
            return Promise.resolve(timelineResponse)
        },
        getTimelineCollection: () => ({
            bulkWrite: operations => {
                timelineWrites.push(...operations)
                return Promise.resolve(
                    {} as Awaited<ReturnType<TimelineCollection['bulkWrite']>>
                )
            },
        }),
    }

    return { calls, deps, state, timelineWrites }
}

describe('processMatch', () => {
    test('drops a job whose payload is malformed without touching the database or Riot', async () => {
        const { calls, deps } = setup()
        const db = new Proxy(deps.db, {
            get: () => {
                throw new Error('database touched')
            },
        })

        await processMatch(
            { data: { matchId: MATCH_ID, matchListId: 'x' } },
            { ...deps, db }
        )

        expect(calls.match).toBe(0)
    })

    test('stores one row per participant and team, then marks the match fetched', async () => {
        const { deps, state } = setup()

        await processMatch(job, deps)

        expect(state.participants).toHaveLength(10)
        expect(state.teams).toHaveLength(2)
        expect(state.match).toMatchObject({
            gameDurationMinutes: 30,
            gameDurationSeconds: 0,
            gameVersion: '15.20.701.1234',
            isFetchedMatchInfo: true,
            isFetchedMatchTimeline: true,
        })
        expect(state.participants[0]).toMatchObject({
            kda: 10,
            matchListId: MATCH_LIST_ID,
            patch: '15.20',
            puuid: 'puuid-0',
            summonerId: null,
        })
        expect(state.teams[0]).toMatchObject({ ban1: 10, ban2: 11, ban3: null })
    })

    test('a match costs one summoner lookup and one transaction of multi-row writes', async () => {
        const { deps, state } = setup()

        await processMatch(job, deps)

        expect(state.statements).toEqual([
            'select match_list',
            'select summoners',
            'begin',
            'insert team_match_info x2',
            'insert match_info x10 returning',
            'update match_list',
            'commit',
            'update match_list',
        ])
    })

    test('links only the participants that are tracked summoners, through the partial-index conflict target', async () => {
        const { deps, state } = setup()
        state.summoners = ['puuid-3', 'puuid-7', 'someone-else']

        await processMatch(job, deps)

        const linked = Object.fromEntries(
            state.participants.map(row => [row.puuid as string, row.summonerId])
        )
        expect(linked).toEqual({
            'puuid-0': null,
            'puuid-1': null,
            'puuid-2': null,
            'puuid-3': 'puuid-3',
            'puuid-4': null,
            'puuid-5': null,
            'puuid-6': null,
            'puuid-7': 'puuid-7',
            'puuid-8': null,
            'puuid-9': null,
        })
        expect(state.participantConflict).toBe(PARTICIPANT_CONFLICT)
    })

    test('stores every bot participant even though they share the puuid BOT', async () => {
        const { deps, state } = setup()
        state.summoners = ['BOT']
        deps.getMatchById = () => {
            const response = matchResponse()
            response.info.participants[8]!.puuid = 'BOT'
            response.info.participants[9]!.puuid = 'BOT'
            return Promise.resolve(response)
        }

        await processMatch(job, deps)

        expect(state.participants).toHaveLength(10)
        expect(
            state.participants.filter(row => row.puuid === 'BOT')
        ).toHaveLength(2)
    })

    test('rows left by an earlier partial write are kept, not duplicated, and still get their timeline', async () => {
        const { deps, state, timelineWrites } = setup()
        for (let index = 0; index < 4; index++)
            state.participants.push({
                id: index + 1,
                matchListId: MATCH_LIST_ID,
                puuid: `puuid-${index}`,
            })

        await processMatch(job, deps)

        expect(state.participants).toHaveLength(10)
        expect(new Set(state.participants.map(row => row.puuid)).size).toBe(10)
        const idByPuuid = new Map(
            state.participants.map(row => [row.puuid, row.id])
        )
        expect<unknown[]>(
            timelineWrites.map(write => upsertOf(write).filter.match_info_id)
        ).toEqual(
            timelineResponse.info.participants.map(p => idByPuuid.get(p.puuid))
        )
    })

    test('a retry after the job died before the fetched flag leaves one row per participant', async () => {
        const { deps, state } = setup()
        state.failNextMatchUpdate = true

        await expect(processMatch(job, deps)).rejects.toThrow(
            'connection terminated'
        )
        expect(state.participants).toHaveLength(0)
        expect(state.teams).toHaveLength(0)
        expect(state.match!.isFetchedMatchInfo).toBe(false)

        await processMatch(job, deps)

        expect(state.participants).toHaveLength(10)
        expect(state.teams).toHaveLength(2)
        expect(state.match!.isFetchedMatchInfo).toBe(true)
        expect(state.match!.isFetchedMatchTimeline).toBe(true)
    })

    test('a remake is marked fetched and stores no participants or timeline', async () => {
        const { calls, deps, state } = setup()
        deps.getMatchById = () => Promise.resolve(matchResponse(120))

        await processMatch(job, deps)

        expect(state.participants).toHaveLength(0)
        expect(state.teams).toHaveLength(0)
        expect(state.match).toMatchObject({
            isFetchedMatchInfo: true,
            isFetchedMatchTimeline: true,
        })
        expect(calls.timeline).toBe(0)
    })

    test('a Riot failure fails the job and leaves the fetched flag unset so the sweep retries', async () => {
        const { deps, state } = setup()
        deps.getMatchById = () =>
            Promise.reject(new Error('Request failed with status code 503'))

        await expect(processMatch(job, deps)).rejects.toThrow('503')

        expect(state.participants).toHaveLength(0)
        expect(state.match).toMatchObject({
            isFetchedMatchInfo: false,
            isFetchedMatchTimeline: false,
        })
    })

    test('a match Riot sends in a shape we cannot read is skipped and fails without retries', async () => {
        const { calls, deps, state } = setup()
        deps.getMatchById = () =>
            Promise.reject(
                new RiotResponseError(
                    'match-v5',
                    'Riot match-v5 response does not match its schema'
                )
            )

        const failure = await processMatch(job, deps).catch(
            (error: unknown) => error
        )

        expect(failure).toBeInstanceOf(UnrecoverableError)
        expect((failure as Error).message).toContain(MATCH_ID)
        expect(state.participants).toHaveLength(0)
        expect(state.match).toMatchObject({
            isFetchedMatchInfo: true,
            isFetchedMatchTimeline: true,
        })
        expect(calls.timeline).toBe(0)
    })

    test('a timeline failure keeps the saved info and leaves only the timeline flag unset', async () => {
        const { deps, state } = setup()
        deps.getMatchTimeline = () =>
            Promise.reject(new Error('API timeout after 15000ms'))

        await processMatch(job, deps)

        expect(state.participants).toHaveLength(10)
        expect(state.match).toMatchObject({
            isFetchedMatchInfo: true,
            isFetchedMatchTimeline: false,
        })
    })

    test('a job re-queued only for its timeline does not fetch the match again', async () => {
        const { calls, deps, state } = setup({
            gameVersion: '15.20.701.1234',
            isFetchedMatchInfo: true,
            isFetchedMatchTimeline: false,
        })

        await processMatch(job, deps)

        expect(calls).toEqual({ match: 0, timeline: 1 })
        expect(state.match!.isFetchedMatchTimeline).toBe(true)
    })

    test('a match that is already fully fetched, or no longer exists, costs no Riot call', async () => {
        const fetched = setup({
            gameVersion: null,
            isFetchedMatchInfo: true,
            isFetchedMatchTimeline: true,
        })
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
        const first = upsertOf(timelineWrites[0])
        expect(first.upsert).toBe(true)
        expect(first.filter).toEqual({ match_info_id: 1 })
        expect(Object.keys(first.update)).toEqual(['$setOnInsert'])
        expect(first.update).toMatchObject({
            $setOnInsert: {
                events: {
                    item_purchases: [{ item_id: 1055, timestamp: 1000 }],
                    skill_level_ups: [{ skill_slot: 1, timestamp: 2000 }],
                },
                match_id: MATCH_ID,
                match_list_id: MATCH_LIST_ID,
                patch: '15.20',
            },
        })
    })

    test('rejects a match id from an unknown platform before touching the database', async () => {
        const { calls, deps } = setup()

        await expect(
            processMatch({ data: { matchId: 'XX9_1', matchListId: 1 } }, deps)
        ).rejects.toThrow('Unknown platform')
        expect(calls.match).toBe(0)
    })
})
