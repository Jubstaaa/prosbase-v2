import type { Database } from '@prosbase/db'
import type {
    FeedResult,
    GameRecord,
    RawEventDetailsResponse,
    RecordedFrame,
    WinSide,
} from '@prosbase/lolesports'
import type { EsportsEvent } from '@prosbase/shared'
import type { SQL } from 'drizzle-orm'

import { esportsGameFrames, esportsGames, esportsWinModels } from '@prosbase/db'
import { afterEach, describe, expect, mock, spyOn, test } from 'bun:test'
import { PgDialect } from 'drizzle-orm/pg-core'

import type { RecorderDeps } from './esports-recorder.ts'

import { createLogger } from '../runtime/logger.ts'
import {
    RECORDER_LOOP,
    recordRecentSeries,
    recordSeries,
    retrainWinModel,
    storeSkipMemory,
} from './esports-recorder.ts'

interface Row {
    [column: string]: unknown
    gameId?: string
    minute?: number
    playedAt?: Date
    trainedAt?: Date
}

const dialect = new PgDialect()
const paramsOf = (condition: unknown) =>
    dialect.sqlToQuery(condition as SQL).params

function fakeDb({
    frames = [],
    games = [],
    models = [],
}: { frames?: Row[]; games?: Row[]; models?: Row[] } = {}) {
    const state = {
        frames,
        gameQueries: [] as string[],
        games,
        insertsBeforeFailure: Infinity,
        models,
    }

    const reader = {
        select: () => ({
            from: (table: unknown) => {
                if (table === esportsWinModels) {
                    const latestFirst = () =>
                        [...state.models].sort(
                            (a, b) =>
                                b.trainedAt!.getTime() - a.trainedAt!.getTime()
                        )
                    return {
                        orderBy: () => ({
                            limit: (n: number) =>
                                Promise.resolve(latestFirst().slice(0, n)),
                        }),
                    }
                }
                if (table === esportsGames) {
                    return {
                        where: (condition: unknown) => {
                            const { params, sql } = dialect.sqlToQuery(
                                condition as SQL
                            )
                            state.gameQueries.push(sql)
                            if (sql.includes('>='))
                                return Promise.resolve(
                                    state.games.filter(
                                        game =>
                                            game.playedAt! >=
                                            new Date(params[0] as string)
                                    )
                                )
                            if (sql.includes('"match_id" in'))
                                return Promise.resolve(
                                    state.games.filter(game =>
                                        params.includes(game.matchId)
                                    )
                                )
                            return Promise.resolve(
                                state.games.filter(game =>
                                    params.includes(game.gameId)
                                )
                            )
                        },
                    }
                }
                if (table === esportsGameFrames) {
                    return {
                        where: (condition: unknown) => {
                            const ids = new Set(paramsOf(condition))
                            return Promise.resolve(
                                state.frames.filter(frame =>
                                    ids.has(frame.gameId)
                                )
                            )
                        },
                    }
                }
                throw new Error('unexpected select')
            },
        }),
    }

    const writer = (target: typeof state) => ({
        insert: (table: unknown) => ({
            values: (input: Row | Row[]) => {
                const rows = Array.isArray(input) ? input : [input]

                const write = () =>
                    Promise.resolve().then(() => {
                        if (state.insertsBeforeFailure-- <= 0)
                            throw new Error('connection terminated')
                        if (table === esportsWinModels)
                            return void target.models.push(
                                ...rows.map(row => ({
                                    ...row,
                                    trainedAt: new Date(),
                                }))
                            )
                        const [list, key] =
                            table === esportsGames
                                ? [target.games, (row: Row) => row.gameId]
                                : table === esportsGameFrames
                                  ? [
                                        target.frames,
                                        (row: Row) =>
                                            `${row.gameId}:${row.minute}`,
                                    ]
                                  : (() => {
                                        throw new Error('unexpected insert')
                                    })()
                        for (const row of rows)
                            if (!list.some(stored => key(stored) === key(row)))
                                list.push(row)
                    })
                return {
                    onConflictDoNothing: write,
                    then: (
                        resolve: () => void,
                        reject: (error: Error) => void
                    ) => write().then(resolve, reject),
                }
            },
        }),
    })

    const db = {
        ...reader,
        ...writer(state),
        transaction: async (work: (tx: unknown) => Promise<void>) => {
            const working = {
                ...state,
                frames: [...state.frames],
                games: [...state.games],
            }
            await work({ ...reader, ...writer(working) })
            state.games = working.games
            state.frames = working.frames
        },
    }
    return { db: db as unknown as Database, state }
}

const side = (gold: number): WinSide => ({
    barons: 0,
    dragons: [],
    gold,
    inhibitors: 0,
    kills: 0,
    towers: 0,
})
const frame = (minute: number): RecordedFrame => ({
    blue: side(1000 * minute),
    minute,
    red: side(900 * minute),
})

const record = (
    blueWins: boolean,
    frames = [frame(1), frame(2)]
): GameRecord => ({
    blueTeamId: 'T1',
    blueWon: blueWins,
    durationMin: frames.length,
    frames,
    patch: '26.21',
    redTeamId: 'GEN',
    startedAt: '2026-11-01T10:00:00Z',
})

const event = (matchId = 'series-1'): EsportsEvent => ({
    bestOf: 3,
    blockName: 'Finals',
    league: { image: null, name: 'LCK', slug: 'lck' },
    matchId,
    startTime: '2026-11-01T10:00:00Z',
    state: 'completed',
    streams: [],
    teams: [],
})

function feed(
    gameIds: string[],
    score: Record<string, number>,
    state = 'completed'
) {
    return () =>
        Promise.resolve<FeedResult<RawEventDetailsResponse>>({
            data: {
                data: {
                    event: {
                        match: {
                            games: gameIds.map(id => ({ id, state })),
                            teams: Object.entries(score).map(
                                ([id, gameWins]) => ({
                                    code: id,
                                    id,
                                    result: { gameWins },
                                })
                            ),
                        },
                    },
                },
            },
            status: 'ok',
        })
}

function records(byGame: Record<string, GameRecord | null>) {
    const loaded: string[] = []
    const loadGameRecord = (gameId: string) => {
        loaded.push(gameId)
        return Promise.resolve(byGame[gameId] ?? null)
    }
    return { loaded, loadGameRecord }
}

const series = { g1: record(true), g2: record(false), g3: record(true) }
const won2to1 = { GEN: 1, T1: 2 }

describe('recordSeries', () => {
    test('stores every game of a series whose winners reproduce the official score', async () => {
        const { db, state } = fakeDb()

        const recorded = await recordSeries(event(), {
            db,
            fetchEventDetails: feed(['g1', 'g2', 'g3'], won2to1),
            ...records(series),
        })

        expect(recorded).toEqual({ games: 3, status: 'recorded' })

        expect(state.games).toEqual([
            expect.objectContaining({
                blueTeamCode: 'T1',
                blueWon: true,
                gameId: 'g1',
                leagueSlug: 'lck',
                matchId: 'series-1',
                redTeamCode: 'GEN',
            }),
            expect.objectContaining({ blueWon: false, gameId: 'g2' }),
            expect.objectContaining({ blueWon: true, gameId: 'g3' }),
        ])
        expect(state.games[0]!.playedAt).toEqual(
            new Date('2026-11-01T10:00:00Z')
        )

        expect(state.frames.filter(row => row.gameId === 'g1')).toEqual([
            expect.objectContaining({
                blueGold: 1000,
                minute: 1,
                redGold: 900,
            }),
            expect.objectContaining({
                blueGold: 2000,
                minute: 2,
                redGold: 1800,
            }),
        ])
    })

    test('stores nothing when the inferred winners contradict the score', async () => {
        const { db, state } = fakeDb()

        const recorded = await recordSeries(event(), {
            db,
            fetchEventDetails: feed(['g1', 'g2', 'g3'], { GEN: 2, T1: 1 }),
            ...records(series),
        })

        expect(recorded).toEqual({
            reason: 'score-mismatch',
            status: 'skipped',
        })
        expect(state.games).toEqual([])
        expect(state.frames).toEqual([])
    })

    test('stores nothing when the feed carries no official score', async () => {
        const { db, state } = fakeDb()

        const recorded = await recordSeries(event(), {
            db,
            fetchEventDetails: feed(['g1', 'g2', 'g3'], {}),
            ...records(series),
        })

        expect(recorded).toEqual({
            reason: 'score-mismatch',
            status: 'skipped',
        })
        expect(state.games).toEqual([])
    })

    test('stores nothing when a game was won by a team the score does not list', async () => {
        const { db, state } = fakeDb()
        const withStranger = {
            ...series,
            g3: { ...record(true), blueTeamId: 'DK' },
        }

        const recorded = await recordSeries(event(), {
            db,
            fetchEventDetails: feed(['g1', 'g2', 'g3'], { GEN: 1, T1: 1 }),
            ...records(withStranger),
        })

        expect(recorded).toEqual({
            reason: 'score-mismatch',
            status: 'skipped',
        })
        expect(state.games).toEqual([])
    })

    test('stores nothing when one game of the series cannot be loaded', async () => {
        const { db, state } = fakeDb()

        const recorded = await recordSeries(event(), {
            db,
            fetchEventDetails: feed(['g1', 'g2', 'g3'], won2to1),
            ...records({ ...series, g2: null }),
        })

        expect(recorded).toEqual({
            reason: 'game-not-loadable',
            status: 'skipped',
        })
        expect(state.games).toEqual([])
    })

    test('ignores games that are not finished', async () => {
        const { db } = fakeDb()
        const { loaded, loadGameRecord } = records(series)

        const recorded = await recordSeries(event(), {
            db,
            fetchEventDetails: feed(['g1'], won2to1, 'inProgress'),
            loadGameRecord,
        })

        expect(recorded).toEqual({
            reason: 'no-completed-games',
            status: 'skipped',
        })
        expect(loaded).toEqual([])
    })

    test('a series already stored is not loaded again', async () => {
        const { db } = fakeDb({
            games: [{ gameId: 'g1' }, { gameId: 'g2' }, { gameId: 'g3' }],
        })
        const { loaded, loadGameRecord } = records(series)

        const recorded = await recordSeries(event(), {
            db,
            fetchEventDetails: feed(['g1', 'g2', 'g3'], won2to1),
            loadGameRecord,
        })

        expect(recorded).toEqual({
            reason: 'already-recorded',
            status: 'skipped',
        })
        expect(loaded).toEqual([])
    })

    test('a partly stored series is completed without duplicating what was there', async () => {
        const { db, state } = fakeDb({
            frames: [{ blueGold: 1000, gameId: 'g1', minute: 1 }],
            games: [{ blueWon: true, gameId: 'g1' }],
        })

        await recordSeries(event(), {
            db,
            fetchEventDetails: feed(['g1', 'g2', 'g3'], won2to1),
            ...records(series),
        })

        expect(state.games.map(game => game.gameId)).toEqual(['g1', 'g2', 'g3'])
        expect(
            state.frames
                .filter(row => row.gameId === 'g1')
                .map(row => row.minute)
        ).toEqual([1, 2])
    })

    test('a failed write leaves none of the series behind', async () => {
        const { db, state } = fakeDb()

        state.insertsBeforeFailure = 2

        await expect(
            recordSeries(event(), {
                db,
                fetchEventDetails: feed(['g1', 'g2', 'g3'], won2to1),
                ...records(series),
            })
        ).rejects.toThrow('connection terminated')
        expect(state.games).toEqual([])
        expect(state.frames).toEqual([])
    })

    test('a feed that does not answer records nothing', async () => {
        const { db, state } = fakeDb()

        const recorded = await recordSeries(event(), {
            db,
            fetchEventDetails: () =>
                Promise.resolve({ reason: 'HTTP 503', status: 'error' }),
            ...records(series),
        })

        expect(recorded).toEqual({
            reason: 'feed-unavailable',
            status: 'skipped',
        })
        expect(state.games).toEqual([])
    })
})

function memoryStore() {
    const entries = new Map<string, { ttl: number; value: string }>()
    return {
        entries,
        get: (key: string) => Promise.resolve(entries.get(key)?.value ?? null),
        set: (key: string, value: string, _mode: 'EX', ttl: number) => {
            entries.set(key, { ttl, value })
            return Promise.resolve('OK')
        },
    }
}

function recentDeps(
    db: Database,
    fetchEventDetails: RecorderDeps['fetchEventDetails'],
    loadGameRecord = () => Promise.resolve<GameRecord | null>(record(true))
) {
    const store = memoryStore()
    const fetched: string[] = []
    const deps = {
        db,
        fetchEventDetails: (matchId: string) => {
            fetched.push(matchId)
            return fetchEventDetails(matchId)
        },
        loadGameRecord,
        skipMemory: storeSkipMemory(store),
    }
    return { deps, fetched, store }
}

function recorderLogLines() {
    const lines: { fields: Record<string, unknown>; level: string }[] = []
    const capture = (level: string) => (fields: Record<string, unknown>) =>
        void lines.push({ fields, level })
    const log = createLogger(RECORDER_LOOP)
    for (const level of ['debug', 'info', 'warn'] as const)
        spyOn(log, level).mockImplementation(capture(level))
    return lines
}

describe('recordRecentSeries', () => {
    afterEach(() => mock.restore())

    test('stops starting new series once the game budget is spent', async () => {
        const { db, state } = fakeDb()
        const { deps, fetched } = recentDeps(db, matchId =>
            feed([`${matchId}-a`, `${matchId}-b`], { GEN: 0, T1: 2 })()
        )

        const recorded = await recordRecentSeries(
            [event('s1'), event('s2'), event('s3')],
            3,
            deps
        )

        expect(fetched).toEqual(['s1', 's2'])
        expect(recorded).toBe(4)
        expect(state.games).toHaveLength(4)
    })

    test('asks the feed only about series the database does not hold yet', async () => {
        const { db, state } = fakeDb({
            games: [
                { gameId: 'old-a', matchId: 'old' },
                { gameId: 'old-b', matchId: 'old' },
            ],
        })
        const { deps, fetched } = recentDeps(db, matchId =>
            feed([`${matchId}-a`], { T1: 1 })()
        )

        const recorded = await recordRecentSeries(
            [event('old'), event('new')],
            6,
            deps
        )

        expect(fetched).toEqual(['new'])
        expect(recorded).toBe(1)
        expect(
            state.gameQueries.filter(sql => sql.includes('"match_id" in'))
        ).toHaveLength(1)
    })

    test('treats a series with any stored game as recorded, even if games are missing', async () => {
        const { db } = fakeDb({
            games: [{ gameId: 'g1', matchId: 'series-1' }],
        })
        const { deps, fetched } = recentDeps(
            db,
            feed(['g1', 'g2', 'g3'], won2to1)
        )

        expect(await recordRecentSeries([event()], 6, deps)).toBe(0)
        expect(fetched).toEqual([])
    })

    test.each([
        [
            'a game cannot be loaded',
            'game-not-loadable',
            feed(['g1', 'g2'], { T1: 2 }),
            () => Promise.resolve(null),
        ],
        [
            'the winners contradict the score',
            'score-mismatch',
            feed(['g1'], { GEN: 1 }),
            () => Promise.resolve(record(true)),
        ],
    ] as const)(
        'remembers for a day a series that cannot be recorded because %s',
        async (_case, reason, details, load) => {
            recorderLogLines()
            const { db } = fakeDb()
            const { deps, fetched, store } = recentDeps(db, details, load)

            await recordRecentSeries([event('stuck')], 6, deps)
            await recordRecentSeries([event('stuck')], 6, deps)

            expect(fetched).toEqual(['stuck'])
            expect([...store.entries.values()]).toEqual([
                { ttl: 24 * 60 * 60, value: reason },
            ])
        }
    )

    test('does not remember a series the feed could not answer for', async () => {
        recorderLogLines()
        const { db } = fakeDb()
        const { deps, fetched } = recentDeps(db, () =>
            Promise.resolve({ reason: 'HTTP 503', status: 'error' })
        )

        await recordRecentSeries([event('down')], 6, deps)
        await recordRecentSeries([event('down')], 6, deps)

        expect(fetched).toEqual(['down', 'down'])
    })

    test('names why a series it could not record was skipped', async () => {
        const lines = recorderLogLines()
        const { db } = fakeDb()
        const { deps } = recentDeps(db, () =>
            Promise.resolve({ reason: 'HTTP 503', status: 'error' })
        )

        await recordRecentSeries([event('down')], 6, deps)

        expect(lines).toContainEqual({
            fields: { matchId: 'down', reason: 'HTTP 503' },
            level: 'warn',
        })
    })

    test('sums up each run with the number of series skipped per reason', async () => {
        const lines = recorderLogLines()
        const { db } = fakeDb()
        const { deps } = recentDeps(db, matchId =>
            matchId === 'down'
                ? Promise.resolve({ reason: 'HTTP 503', status: 'error' })
                : feed([`${matchId}-a`], { T1: 1 })()
        )

        await recordRecentSeries([event('ok'), event('down')], 6, deps)

        expect(lines).toContainEqual({
            fields: { recorded: 1, skipped: { 'feed-unavailable': 1 } },
            level: 'info',
        })
    })

    test('warns when every series it looked at had no finished game', async () => {
        const lines = recorderLogLines()
        const { db } = fakeDb()
        const { deps } = recentDeps(db, feed(['g1'], won2to1, 'inProgress'))

        await recordRecentSeries([event('a'), event('b')], 6, deps)

        expect(
            lines
                .filter(({ level }) => level === 'warn')
                .map(({ fields }) => fields)
        ).toEqual([{ recorded: 0, series: 2 }])
    })
})

describe('retrainWinModel', () => {
    function learnableGames(count: number) {
        let seed = 1
        const random = () =>
            (seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31
        const games: Row[] = []
        const frames: Row[] = []
        for (let g = 0; g < count; g++) {
            const lead = (random() - 0.5) * 8000
            const baron = random() < 0.5 ? 1 : 0
            const blueWon =
                random() <
                1 / (1 + Math.exp(-(lead / 2000 + (baron ? 1.5 : -1.5))))
            games.push({ blueWon, gameId: `g${g}`, playedAt: new Date() })
            for (const minute of [10, 20, 30]) {
                const late = minute >= 20
                frames.push({
                    gameId: `g${g}`,
                    minute,
                    ...{
                        blueGold: 20_000 + minute * 1500 + lead * (minute / 30),
                        redGold: 20_000 + minute * 1500,
                    },
                    ...{
                        blueInhibitors: 0,
                        blueKills: 0,
                        blueTowers: 0,
                        redInhibitors: 0,
                        redKills: 0,
                        redTowers: 0,
                    },
                    ...{
                        blueBarons: late ? baron : 0,
                        blueDragons: [],
                        redBarons: late ? 1 - baron : 0,
                        redDragons: [],
                    },
                })
            }
        }
        return { frames, games }
    }

    test('publishes a model trained on the recorded games', async () => {
        const { db, state } = fakeDb(learnableGames(300))

        await retrainWinModel({ db })

        expect(state.models).toEqual([
            expect.objectContaining({
                games: 300,
                weights: expect.any(Object),
            }),
        ])
    })

    test('keeps the current model when it is less than a day old', async () => {
        const { db, state } = fakeDb({
            ...learnableGames(300),
            models: [{ trainedAt: new Date(Date.now() - 60 * 60_000) }],
        })

        await retrainWinModel({ db })

        expect(state.models).toHaveLength(1)
    })

    test('retrains a fresh model anyway when forced', async () => {
        const { db, state } = fakeDb({
            ...learnableGames(300),
            models: [{ trainedAt: new Date(Date.now() - 60 * 60_000) }],
        })

        await retrainWinModel({ db, force: true })

        expect(state.models).toHaveLength(2)
    })

    test('does not publish a model trained on too few games', async () => {
        const { db, state } = fakeDb(learnableGames(40))

        await retrainWinModel({ db })

        expect(state.models).toEqual([])
    })

    test('leaves out games older than a year', async () => {
        const recent = learnableGames(300)
        const stale = learnableGames(50)
        const old = new Date(Date.now() - 400 * 24 * 60 * 60_000)
        const { db, state } = fakeDb({
            frames: [
                ...recent.frames,
                ...stale.frames.map(row => ({
                    ...row,
                    gameId: `old-${row.gameId}`,
                })),
            ],
            games: [
                ...recent.games,
                ...stale.games.map(game => ({
                    ...game,
                    gameId: `old-${game.gameId}`,
                    playedAt: old,
                })),
            ],
        })

        await retrainWinModel({ db })

        expect(state.models).toEqual([expect.objectContaining({ games: 300 })])
    })
})
