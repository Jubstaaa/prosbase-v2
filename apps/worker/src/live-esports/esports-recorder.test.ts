import { afterEach, describe, expect, mock, spyOn, test } from 'bun:test'
import { esportsGameFrames, esportsGames, esportsWinModels } from '@prosbase/db'
import type { Database } from '@prosbase/db'
import type { FeedResult, GameRecord, RawEventDetailsResponse, RecordedFrame, WinSide } from '@prosbase/lolesports'
import type { EsportsEvent } from '@prosbase/shared'
import { PgDialect } from 'drizzle-orm/pg-core'
import type { SQL } from 'drizzle-orm'
import { createLogger } from '../runtime/logger.ts'
import { RECORDER_LOOP, recordRecentSeries, recordSeries, retrainWinModel, storeSkipMemory } from './esports-recorder.ts'
import type { RecorderDeps } from './esports-recorder.ts'

type Row = { [column: string]: unknown; gameId?: string; minute?: number; playedAt?: Date; trainedAt?: Date }

const dialect = new PgDialect()
const paramsOf = (condition: unknown) => dialect.sqlToQuery(condition as SQL).params

// Stands in for Postgres: one transaction is applied whole or not at all, and the two
// tables keep their primary keys (game id; game id + minute) with ON CONFLICT DO NOTHING.
function fakeDb({ games = [], frames = [], models = [] }: { games?: Row[]; frames?: Row[]; models?: Row[] } = {}) {
    const state = { games, frames, models, insertsBeforeFailure: Infinity, gameQueries: [] as string[] }

    const reader = {
        select: () => ({
            from: (table: unknown) => {
                if (table === esportsWinModels) {
                    const latestFirst = () => [...state.models].sort((a, b) => b.trainedAt!.getTime() - a.trainedAt!.getTime())
                    return { orderBy: () => ({ limit: (n: number) => Promise.resolve(latestFirst().slice(0, n)) }) }
                }
                if (table === esportsGames) {
                    return {
                        where: (condition: unknown) => {
                            const { sql, params } = dialect.sqlToQuery(condition as SQL)
                            state.gameQueries.push(sql)
                            if (sql.includes('>='))
                                return Promise.resolve(state.games.filter((game) => game.playedAt! >= new Date(params[0] as string)))
                            if (sql.includes('"match_id" in'))
                                return Promise.resolve(state.games.filter((game) => params.includes(game.matchId)))
                            return Promise.resolve(state.games.filter((game) => params.includes(game.gameId)))
                        },
                    }
                }
                if (table === esportsGameFrames) {
                    return {
                        where: (condition: unknown) => {
                            const ids = new Set(paramsOf(condition))
                            return Promise.resolve(state.frames.filter((frame) => ids.has(frame.gameId)))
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
                // A throw below becomes a rejection, as a failed statement would.
                const write = () =>
                    Promise.resolve().then(() => {
                        if (state.insertsBeforeFailure-- <= 0) throw new Error('connection terminated')
                        if (table === esportsWinModels)
                            return void target.models.push(...rows.map((row) => ({ ...row, trainedAt: new Date() })))
                        const [list, key] =
                            table === esportsGames
                                ? [target.games, (row: Row) => row.gameId]
                                : table === esportsGameFrames
                                  ? [target.frames, (row: Row) => `${row.gameId}:${row.minute}`]
                                  : (() => {
                                        throw new Error('unexpected insert')
                                    })()
                        for (const row of rows) if (!list.some((stored) => key(stored) === key(row))) list.push(row)
                    })
                return {
                    then: (resolve: () => void, reject: (error: Error) => void) => write().then(resolve, reject),
                    onConflictDoNothing: write,
                }
            },
        }),
    })

    const db = {
        ...reader,
        ...writer(state),
        transaction: async (work: (tx: unknown) => Promise<void>) => {
            const working = { ...state, games: [...state.games], frames: [...state.frames] }
            await work({ ...reader, ...writer(working) })
            state.games = working.games
            state.frames = working.frames
        },
    }
    return { db: db as unknown as Database, state }
}

const side = (gold: number): WinSide => ({ gold, kills: 0, towers: 0, inhibitors: 0, barons: 0, dragons: [] })
const frame = (minute: number): RecordedFrame => ({ minute, blue: side(1000 * minute), red: side(900 * minute) })

const record = (blueWins: boolean, frames = [frame(1), frame(2)]): GameRecord => ({
    startedAt: '2026-11-01T10:00:00Z',
    durationMin: frames.length,
    patch: '26.21',
    blueTeamId: 'T1',
    redTeamId: 'GEN',
    blueWon: blueWins,
    frames,
})

const event = (matchId = 'series-1'): EsportsEvent => ({
    matchId,
    startTime: '2026-11-01T10:00:00Z',
    state: 'completed',
    blockName: 'Finals',
    league: { slug: 'lck', name: 'LCK', image: null },
    bestOf: 3,
    teams: [],
    streams: [],
})

// A best-of-three T1 won 2-1: the feed's games, and the official score per team.
function feed(gameIds: string[], score: Record<string, number>, state = 'completed') {
    return () =>
        Promise.resolve<FeedResult<RawEventDetailsResponse>>({
            status: 'ok',
            data: {
                data: {
                    event: {
                        match: {
                            teams: Object.entries(score).map(([id, gameWins]) => ({ id, code: id, result: { gameWins } })),
                            games: gameIds.map((id) => ({ id, state })),
                        },
                    },
                },
            },
        })
}

function records(byGame: Record<string, GameRecord | null>) {
    const loaded: string[] = []
    const loadGameRecord = (gameId: string) => {
        loaded.push(gameId)
        return Promise.resolve(byGame[gameId] ?? null)
    }
    return { loadGameRecord, loaded }
}

const series = { g1: record(true), g2: record(false), g3: record(true) }
const won2to1 = { T1: 2, GEN: 1 }

describe('recordSeries', () => {
    test('stores every game of a series whose winners reproduce the official score', async () => {
        const { db, state } = fakeDb()

        const recorded = await recordSeries(event(), { db, fetchEventDetails: feed(['g1', 'g2', 'g3'], won2to1), ...records(series) })

        expect(recorded).toEqual({ status: 'recorded', games: 3 })
        // eslint-disable-next-line @typescript-eslint/no-unsafe-argument -- bun-types types asymmetric matchers as any
        expect(state.games).toEqual([
            expect.objectContaining({
                gameId: 'g1',
                matchId: 'series-1',
                leagueSlug: 'lck',
                blueTeamCode: 'T1',
                redTeamCode: 'GEN',
                blueWon: true,
            }),
            expect.objectContaining({ gameId: 'g2', blueWon: false }),
            expect.objectContaining({ gameId: 'g3', blueWon: true }),
        ])
        expect(state.games[0]!.playedAt).toEqual(new Date('2026-11-01T10:00:00Z'))
        // eslint-disable-next-line @typescript-eslint/no-unsafe-argument -- bun-types types asymmetric matchers as any
        expect(state.frames.filter((row) => row.gameId === 'g1')).toEqual([
            expect.objectContaining({ minute: 1, blueGold: 1000, redGold: 900 }),
            expect.objectContaining({ minute: 2, blueGold: 2000, redGold: 1800 }),
        ])
    })

    test('stores nothing when the inferred winners contradict the score', async () => {
        const { db, state } = fakeDb()

        const recorded = await recordSeries(event(), {
            db,
            fetchEventDetails: feed(['g1', 'g2', 'g3'], { T1: 1, GEN: 2 }),
            ...records(series),
        })

        expect(recorded).toEqual({ status: 'skipped', reason: 'score-mismatch' })
        expect(state.games).toEqual([])
        expect(state.frames).toEqual([])
    })

    // Regression: with no teams in the feed, `every` over an empty list passed the score
    // check, so unverified winners were stored and trained on.
    test('stores nothing when the feed carries no official score', async () => {
        const { db, state } = fakeDb()

        const recorded = await recordSeries(event(), { db, fetchEventDetails: feed(['g1', 'g2', 'g3'], {}), ...records(series) })

        expect(recorded).toEqual({ status: 'skipped', reason: 'score-mismatch' })
        expect(state.games).toEqual([])
    })

    test('stores nothing when a game was won by a team the score does not list', async () => {
        const { db, state } = fakeDb()
        const withStranger = { ...series, g3: { ...record(true), blueTeamId: 'DK' } }

        const recorded = await recordSeries(event(), {
            db,
            fetchEventDetails: feed(['g1', 'g2', 'g3'], { T1: 1, GEN: 1 }),
            ...records(withStranger),
        })

        expect(recorded).toEqual({ status: 'skipped', reason: 'score-mismatch' })
        expect(state.games).toEqual([])
    })

    test('stores nothing when one game of the series cannot be loaded', async () => {
        const { db, state } = fakeDb()

        const recorded = await recordSeries(event(), {
            db,
            fetchEventDetails: feed(['g1', 'g2', 'g3'], won2to1),
            ...records({ ...series, g2: null }),
        })

        expect(recorded).toEqual({ status: 'skipped', reason: 'game-not-loadable' })
        expect(state.games).toEqual([])
    })

    test('ignores games that are not finished', async () => {
        const { db } = fakeDb()
        const { loadGameRecord, loaded } = records(series)

        const recorded = await recordSeries(event(), { db, fetchEventDetails: feed(['g1'], won2to1, 'inProgress'), loadGameRecord })

        expect(recorded).toEqual({ status: 'skipped', reason: 'no-completed-games' })
        expect(loaded).toEqual([])
    })

    test('a series already stored is not loaded again', async () => {
        const { db } = fakeDb({ games: [{ gameId: 'g1' }, { gameId: 'g2' }, { gameId: 'g3' }] })
        const { loadGameRecord, loaded } = records(series)

        const recorded = await recordSeries(event(), { db, fetchEventDetails: feed(['g1', 'g2', 'g3'], won2to1), loadGameRecord })

        expect(recorded).toEqual({ status: 'skipped', reason: 'already-recorded' })
        expect(loaded).toEqual([])
    })

    test('a partly stored series is completed without duplicating what was there', async () => {
        const { db, state } = fakeDb({ games: [{ gameId: 'g1', blueWon: true }], frames: [{ gameId: 'g1', minute: 1, blueGold: 1000 }] })

        await recordSeries(event(), { db, fetchEventDetails: feed(['g1', 'g2', 'g3'], won2to1), ...records(series) })

        expect(state.games.map((game) => game.gameId)).toEqual(['g1', 'g2', 'g3'])
        expect(state.frames.filter((row) => row.gameId === 'g1').map((row) => row.minute)).toEqual([1, 2])
    })

    test('a failed write leaves none of the series behind', async () => {
        const { db, state } = fakeDb()
        // The third statement is the second game: the first game and its frames are already written.
        state.insertsBeforeFailure = 2

        await expect(
            recordSeries(event(), { db, fetchEventDetails: feed(['g1', 'g2', 'g3'], won2to1), ...records(series) }),
        ).rejects.toThrow('connection terminated')
        expect(state.games).toEqual([])
        expect(state.frames).toEqual([])
    })

    test('a feed that does not answer records nothing', async () => {
        const { db, state } = fakeDb()

        const recorded = await recordSeries(event(), {
            db,
            fetchEventDetails: () => Promise.resolve({ status: 'error', reason: 'HTTP 503' }),
            ...records(series),
        })

        expect(recorded).toEqual({ status: 'skipped', reason: 'feed-unavailable' })
        expect(state.games).toEqual([])
    })
})

// Stands in for Redis behind the recorder's skip memory: values with their TTLs.
function memoryStore() {
    const entries = new Map<string, { value: string; ttl: number }>()
    return {
        entries,
        get: (key: string) => Promise.resolve(entries.get(key)?.value ?? null),
        set: (key: string, value: string, _mode: 'EX', ttl: number) => {
            entries.set(key, { value, ttl })
            return Promise.resolve('OK')
        },
    }
}

function recentDeps(
    db: Database,
    fetchEventDetails: RecorderDeps['fetchEventDetails'],
    loadGameRecord = () => Promise.resolve<GameRecord | null>(record(true)),
) {
    const store = memoryStore()
    const fetched: string[] = []
    const deps = {
        db,
        loadGameRecord,
        fetchEventDetails: (matchId: string) => {
            fetched.push(matchId)
            return fetchEventDetails(matchId)
        },
        skipMemory: storeSkipMemory(store),
    }
    return { deps, fetched, store }
}

function recorderLogLines() {
    const lines: { level: string; fields: Record<string, unknown> }[] = []
    const capture = (level: string) => (fields: Record<string, unknown>) => void lines.push({ level, fields })
    const log = createLogger(RECORDER_LOOP)
    for (const level of ['debug', 'info', 'warn'] as const) spyOn(log, level).mockImplementation(capture(level))
    return lines
}

describe('recordRecentSeries', () => {
    afterEach(() => mock.restore())

    test('stops starting new series once the game budget is spent', async () => {
        const { db, state } = fakeDb()
        const { deps, fetched } = recentDeps(db, (matchId) => feed([`${matchId}-a`, `${matchId}-b`], { T1: 2, GEN: 0 })())

        const recorded = await recordRecentSeries([event('s1'), event('s2'), event('s3')], 3, deps)

        expect(fetched).toEqual(['s1', 's2'])
        expect(recorded).toBe(4)
        expect(state.games).toHaveLength(4)
    })

    // The feed is unofficial and the recent list rarely changes between runs, so a series the
    // database already holds is skipped before any request goes out.
    test('asks the feed only about series the database does not hold yet', async () => {
        const { db, state } = fakeDb({
            games: [
                { gameId: 'old-a', matchId: 'old' },
                { gameId: 'old-b', matchId: 'old' },
            ],
        })
        const { deps, fetched } = recentDeps(db, (matchId) => feed([`${matchId}-a`], { T1: 1 })())

        const recorded = await recordRecentSeries([event('old'), event('new')], 6, deps)

        expect(fetched).toEqual(['new'])
        expect(recorded).toBe(1)
        expect(state.gameQueries.filter((sql) => sql.includes('"match_id" in'))).toHaveLength(1)
    })

    // Deliberate: series are written in one transaction, so a stored subset under a match id
    // can only be legacy data, which the backfill script (recordSeries with its known-games
    // check) completes. Counting games per series here would refetch every finished series
    // whose feed lists an extra unfinished game.
    test('treats a series with any stored game as recorded, even if games are missing', async () => {
        const { db } = fakeDb({ games: [{ gameId: 'g1', matchId: 'series-1' }] })
        const { deps, fetched } = recentDeps(db, feed(['g1', 'g2', 'g3'], won2to1))

        expect(await recordRecentSeries([event()], 6, deps)).toBe(0)
        expect(fetched).toEqual([])
    })

    test.each([
        ['a game cannot be loaded', 'game-not-loadable', feed(['g1', 'g2'], { T1: 2 }), () => Promise.resolve(null)],
        ['the winners contradict the score', 'score-mismatch', feed(['g1'], { GEN: 1 }), () => Promise.resolve(record(true))],
    ] as const)('remembers for a day a series that cannot be recorded because %s', async (_case, reason, details, load) => {
        recorderLogLines()
        const { db } = fakeDb()
        const { deps, fetched, store } = recentDeps(db, details, load)

        await recordRecentSeries([event('stuck')], 6, deps)
        await recordRecentSeries([event('stuck')], 6, deps)

        expect(fetched).toEqual(['stuck'])
        expect([...store.entries.values()]).toEqual([{ value: reason, ttl: 24 * 60 * 60 }])
    })

    test('does not remember a series the feed could not answer for', async () => {
        recorderLogLines()
        const { db } = fakeDb()
        const { deps, fetched } = recentDeps(db, () => Promise.resolve({ status: 'error', reason: 'HTTP 503' }))

        await recordRecentSeries([event('down')], 6, deps)
        await recordRecentSeries([event('down')], 6, deps)

        expect(fetched).toEqual(['down', 'down'])
    })

    test('names why a series it could not record was skipped', async () => {
        const lines = recorderLogLines()
        const { db } = fakeDb()
        const { deps } = recentDeps(db, () => Promise.resolve({ status: 'error', reason: 'HTTP 503' }))

        await recordRecentSeries([event('down')], 6, deps)

        expect(lines).toContainEqual({ level: 'warn', fields: { matchId: 'down', reason: 'HTTP 503' } })
    })

    test('sums up each run with the number of series skipped per reason', async () => {
        const lines = recorderLogLines()
        const { db } = fakeDb()
        const { deps } = recentDeps(db, (matchId) =>
            matchId === 'down' ? Promise.resolve({ status: 'error', reason: 'HTTP 503' }) : feed([`${matchId}-a`], { T1: 1 })(),
        )

        await recordRecentSeries([event('ok'), event('down')], 6, deps)

        expect(lines).toContainEqual({ level: 'info', fields: { recorded: 1, skipped: { 'feed-unavailable': 1 } } })
    })

    // Recent series are finished ones; none with a finished game means the feed's game states
    // have changed shape, which would otherwise stop recording without a word.
    test('warns when every series it looked at had no finished game', async () => {
        const lines = recorderLogLines()
        const { db } = fakeDb()
        const { deps } = recentDeps(db, feed(['g1'], won2to1, 'inProgress'))

        await recordRecentSeries([event('a'), event('b')], 6, deps)

        expect(lines.filter(({ level }) => level === 'warn').map(({ fields }) => fields)).toEqual([{ series: 2, recorded: 0 }])
    })
})

describe('retrainWinModel', () => {
    // Games where the gold lead and the baron both move the odds, so the full model beats the
    // gold-only baseline and comes out calibrated: a model the publisher must accept.
    function learnableGames(count: number) {
        let seed = 1
        const random = () => (seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31
        const games: Row[] = []
        const frames: Row[] = []
        for (let g = 0; g < count; g++) {
            const lead = (random() - 0.5) * 8000
            const baron = random() < 0.5 ? 1 : 0
            const blueWon = random() < 1 / (1 + Math.exp(-(lead / 2000 + (baron ? 1.5 : -1.5))))
            games.push({ gameId: `g${g}`, blueWon, playedAt: new Date() })
            for (const minute of [10, 20, 30]) {
                const late = minute >= 20
                frames.push({
                    gameId: `g${g}`,
                    minute,
                    ...{ blueGold: 20_000 + minute * 1500 + lead * (minute / 30), redGold: 20_000 + minute * 1500 },
                    ...{ blueKills: 0, redKills: 0, blueTowers: 0, redTowers: 0, blueInhibitors: 0, redInhibitors: 0 },
                    ...{ blueBarons: late ? baron : 0, redBarons: late ? 1 - baron : 0, blueDragons: [], redDragons: [] },
                })
            }
        }
        return { games, frames }
    }

    test('publishes a model trained on the recorded games', async () => {
        const { db, state } = fakeDb(learnableGames(300))

        await retrainWinModel({ db })

        // eslint-disable-next-line @typescript-eslint/no-unsafe-argument, @typescript-eslint/no-unsafe-assignment -- bun-types types asymmetric matchers as any
        expect(state.models).toEqual([expect.objectContaining({ games: 300, weights: expect.any(Object) })])
    })

    test('keeps the current model when it is less than a day old', async () => {
        const { db, state } = fakeDb({ ...learnableGames(300), models: [{ trainedAt: new Date(Date.now() - 60 * 60_000) }] })

        await retrainWinModel({ db })

        expect(state.models).toHaveLength(1)
    })

    test('retrains a fresh model anyway when forced', async () => {
        const { db, state } = fakeDb({ ...learnableGames(300), models: [{ trainedAt: new Date(Date.now() - 60 * 60_000) }] })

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
            games: [...recent.games, ...stale.games.map((game) => ({ ...game, gameId: `old-${game.gameId}`, playedAt: old }))],
            frames: [...recent.frames, ...stale.frames.map((row) => ({ ...row, gameId: `old-${row.gameId}` }))],
        })

        await retrainWinModel({ db })

        // eslint-disable-next-line @typescript-eslint/no-unsafe-argument -- bun-types types asymmetric matchers as any
        expect(state.models).toEqual([expect.objectContaining({ games: 300 })])
    })
})
