import { afterEach, beforeEach, describe, expect, mock, spyOn, test } from 'bun:test'
import { ESPORTS_KEYS } from '@prosbase/lolesports'
import type { FeedResult, GameEventCursor, LiveGameRef, RawWindow, RawWindowFrame, SnapshotResult } from '@prosbase/lolesports'
import type { EsportsGameEvent, EsportsGameSnapshot, EsportsSide } from '@prosbase/shared'
import { createLogger } from '../runtime/logger.ts'
import { LIVE_GAMES_LOOP, pollLiveGames } from './esports-live-games.ts'
import type { LiveGamesDeps } from './esports-live-games.ts'

const log = createLogger(LIVE_GAMES_LOOP)
const NOW = Date.parse('2026-11-21T12:00:00Z')
const DAY_S = 24 * 60 * 60

beforeEach(() => {
    spyOn(log, 'warn').mockImplementation(() => undefined)
})
afterEach(() => mock.restore())

function memoryStore(initial: Record<string, unknown> = {}) {
    const entries = new Map(Object.entries(initial).map(([key, value]) => [key, { value: JSON.stringify(value), ttl: 0 }]))
    return {
        entries,
        read: <T>(key: string) => {
            const entry = entries.get(key)
            return entry ? (JSON.parse(entry.value) as T) : undefined
        },
        ttlOf: (key: string) => entries.get(key)?.ttl,
        get: (key: string) => Promise.resolve(entries.get(key)?.value ?? null),
        set: (key: string, value: string, _mode: 'EX', ttl: number) => {
            entries.set(key, { value, ttl })
            return Promise.resolve('OK')
        },
    }
}

const ok = <T>(data: T): FeedResult<T> => ({ status: 'ok', data })
const ref = (gameId: string): LiveGameRef => ({ gameId, matchId: `match-${gameId}`, teamCodes: {} })
// Game minutes of a game that began half an hour before NOW.
const minute = (n: number) => new Date(NOW - (30 - n) * 60_000).toISOString()

function frame(at: string, blueTowers = 0, gameState = 'in_game'): RawWindowFrame {
    return { rfc460Timestamp: at, gameState, blueTeam: { towers: blueTowers }, redTeam: { towers: 0 } }
}

const side = (teamId: string): EsportsSide => ({ teamId, gold: 0, kills: 0, towers: 0, inhibitors: 0, barons: 0, dragons: [], players: [] })
const gameSnapshot: EsportsGameSnapshot = {
    hasStats: true,
    frameState: 'in_game',
    frameTime: minute(10),
    patch: '16.22',
    blue: side('blue-team'),
    red: side('red-team'),
}
const snapshot = (window?: RawWindow): SnapshotResult => ({ status: 'ok', snapshot: gameSnapshot, window })

interface Scenario {
    stored?: Record<string, unknown>
    snapshots?: Record<string, SnapshotResult>
    latestWindows?: Record<string, RawWindow>
    firstWindows?: Record<string, RawWindow>
    failingFirstWindows?: string[]
}

function setup({ stored = {}, snapshots = {}, latestWindows = {}, firstWindows = {}, failingFirstWindows = [] }: Scenario = {}) {
    const store = memoryStore(stored)
    // Window calls made to record events; snapshots go through loadGameSnapshot instead.
    const windowCalls: string[] = []
    const givenUp: { gameId: string; matchId: string; failures: number }[] = []
    const deps: LiveGamesDeps = {
        reportGivenUp: (game, failures) => {
            givenUp.push({ gameId: game.gameId, matchId: game.matchId, failures })
            return Promise.resolve()
        },
        loadGameSnapshot: (gameId) => Promise.resolve(snapshots[gameId] ?? { status: 'empty' }),
        fetchLatestWindow: (gameId) => {
            windowCalls.push(gameId)
            return Promise.resolve(latestWindows[gameId] ? ok(latestWindows[gameId]) : { status: 'empty' })
        },
        fetchWindow: (gameId) => {
            windowCalls.push(gameId)
            if (failingFirstWindows.includes(gameId)) return Promise.reject(new Error('socket hang up'))
            return Promise.resolve(firstWindows[gameId] ? ok(firstWindows[gameId]) : { status: 'empty' })
        },
        now: () => NOW,
    }
    const run = () => pollLiveGames(store, deps)
    const followed = () => store.read<LiveGameRef[]>(ESPORTS_KEYS.eventGames)?.map((game) => game.gameId)
    const events = (gameId: string) => store.read<EsportsGameEvent[]>(ESPORTS_KEYS.events(gameId))
    const cursor = (gameId: string) => store.read<GameEventCursor>(ESPORTS_KEYS.eventCursor(gameId))
    return { store, run, followed, events, cursor, windowCalls, givenUp }
}

describe('pollLiveGames', () => {
    test('publishes a snapshot of every live game', async () => {
        const { store, run } = setup({
            stored: { [ESPORTS_KEYS.liveGames]: [ref('g1'), ref('g2')] },
            snapshots: { g1: snapshot(), g2: { status: 'empty' } },
        })

        await run()

        expect(store.read(ESPORTS_KEYS.liveSnapshot('g1'))).toEqual(gameSnapshot)
        expect(store.ttlOf(ESPORTS_KEYS.liveSnapshot('g1'))).toBe(3 * 60)
        expect(store.entries.has(ESPORTS_KEYS.liveSnapshot('g2'))).toBe(false)
    })

    test('logs a game whose snapshot failed and still follows its events', async () => {
        const { run, followed } = setup({
            stored: { [ESPORTS_KEYS.liveGames]: [ref('g1')] },
            snapshots: { g1: { status: 'error', reason: '502' } },
            firstWindows: { g1: { frames: [frame(minute(0))] } },
            latestWindows: { g1: { frames: [frame(minute(25))] } },
        })

        await run()

        expect(log.warn).toHaveBeenCalledWith({ gameId: 'g1' }, 'Game g1: 502')
        expect(followed()).toEqual(['g1'])
    })

    test('starts a new game from its first frame and records what changed since', async () => {
        const latest = { frames: [frame(minute(24)), frame(minute(25), 1)] }
        const { store, run, events, cursor, followed } = setup({
            stored: { [ESPORTS_KEYS.liveGames]: [ref('g1')] },
            snapshots: { g1: snapshot(latest) },
            firstWindows: { g1: { frames: [frame(minute(0))] } },
        })

        await run()

        expect(events('g1')?.map((event) => ({ type: event.type, side: event.side, gameSeconds: event.gameSeconds }))).toEqual([
            { type: 'tower', side: 'blue', gameSeconds: 25 * 60 },
        ])
        expect(cursor('g1')).toMatchObject({ startedAt: minute(0), frameAt: minute(25) })
        expect(store.ttlOf(ESPORTS_KEYS.eventCursor('g1'))).toBe(14 * DAY_S)
        expect(followed()).toEqual(['g1'])
    })

    // Riot's schedule calls a game finished minutes before its feed reaches the last frame.
    test('keeps following a game that left the schedule until its feed settles', async () => {
        const { run, followed, events } = setup({
            stored: {
                [ESPORTS_KEYS.eventGames]: [ref('ending'), ref('ended')],
                [ESPORTS_KEYS.eventCursor('ending')]: cursorAt(minute(20)),
                [ESPORTS_KEYS.eventCursor('ended')]: cursorAt(minute(20)),
            },
            latestWindows: {
                ending: { frames: [frame(minute(29), 2)] },
                ended: { frames: [frame(minute(29), 1, 'finished')] },
            },
        })

        await run()

        expect(followed()).toEqual(['ending'])
        expect(events('ended')).toHaveLength(1)
    })

    test('drops a game whose stats are switched off', async () => {
        const { run, followed, cursor } = setup({ stored: { [ESPORTS_KEYS.liveGames]: [ref('g1')] }, snapshots: { g1: snapshot() } })

        await run()

        expect(followed()).toEqual([])
        expect(cursor('g1')).toBeUndefined()
    })

    test('keeps following a game whose recording failed, so the next poll retries it', async () => {
        const { run, followed } = setup({
            stored: { [ESPORTS_KEYS.liveGames]: [ref('g1')] },
            snapshots: { g1: snapshot({ frames: [frame(minute(10))] }) },
            failingFirstWindows: ['g1'],
        })

        await run()

        expect(followed()).toEqual(['g1'])
        expect(log.warn).toHaveBeenCalledWith(expect.objectContaining({ gameId: 'g1' }), 'Recording events for game g1 failed')
    })

    describe('a game whose recording keeps failing', () => {
        const failures = (store: { read: <T>(key: string) => T | undefined }) =>
            store
                .read<{ gameId: string; recordingFailures?: number }[]>(ESPORTS_KEYS.eventGames)
                ?.map((game) => [game.gameId, game.recordingFailures ?? 0])

        test('counts each consecutive failure on the followed game', async () => {
            const { store, run } = setup({
                stored: { [ESPORTS_KEYS.eventGames]: [{ ...ref('g1'), recordingFailures: 4 }] },
                failingFirstWindows: ['g1'],
            })

            await run()

            expect(failures(store)).toEqual([['g1', 5]])
        })

        // 90 polls at 10 s apart: a quarter of an hour of failures in a row.
        test('is dropped once it has failed 90 times in a row', async () => {
            const { run, followed } = setup({
                stored: { [ESPORTS_KEYS.eventGames]: [{ ...ref('g1'), recordingFailures: 89 }] },
                failingFirstWindows: ['g1'],
            })

            await run()

            expect(followed()).toEqual([])
            expect(log.warn).toHaveBeenCalledWith({ gameId: 'g1', failures: 90 }, 'Giving up on events for game g1 after 90 failed polls')
        })

        test('keeps its count while it is also live, so being on the schedule does not reset it', async () => {
            const { store, run } = setup({
                stored: {
                    [ESPORTS_KEYS.liveGames]: [ref('g1')],
                    [ESPORTS_KEYS.eventGames]: [{ ...ref('g1'), recordingFailures: 10 }],
                },
                failingFirstWindows: ['g1'],
            })

            await run()

            expect(failures(store)).toEqual([['g1', 11]])
        })

        // The schedule rewrites the live list every minute while Riot shows the game running.
        test('stays given up while the schedule still lists the game as live', async () => {
            const { store, run, windowCalls } = setup({
                stored: {
                    [ESPORTS_KEYS.liveGames]: [ref('g1')],
                    [ESPORTS_KEYS.eventGames]: [{ ...ref('g1'), recordingFailures: 89 }],
                },
                failingFirstWindows: ['g1'],
            })

            await run()
            const callsWhenGivingUp = windowCalls.length
            await run()

            expect(windowCalls).toHaveLength(callsWhenGivingUp)
            expect(failures(store)).toEqual([['g1', 90]])
        })

        // The warning alone goes unseen; the give-up means the match page shows no events.
        test('reports the give-up once, not on every poll that keeps it given up', async () => {
            const { run, givenUp } = setup({
                stored: {
                    [ESPORTS_KEYS.liveGames]: [ref('g1')],
                    [ESPORTS_KEYS.eventGames]: [{ ...ref('g1'), recordingFailures: 88 }],
                },
                failingFirstWindows: ['g1'],
            })

            await run()
            expect(givenUp).toEqual([])
            await run()
            await run()

            expect(givenUp).toEqual([{ gameId: 'g1', matchId: 'match-g1', failures: 90 }])
        })

        test('is forgotten once it has left the live schedule', async () => {
            const { run, followed, windowCalls } = setup({
                stored: { [ESPORTS_KEYS.liveGames]: [], [ESPORTS_KEYS.eventGames]: [{ ...ref('g1'), recordingFailures: 90 }] },
            })

            await run()

            expect(followed()).toEqual([])
            expect(windowCalls).toEqual([])
        })

        test('starts counting afresh after a poll that records', async () => {
            const { store, run } = setup({
                stored: {
                    [ESPORTS_KEYS.eventGames]: [{ ...ref('g1'), recordingFailures: 50 }],
                    [ESPORTS_KEYS.eventCursor('g1')]: cursorAt(minute(20)),
                },
                latestWindows: { g1: { frames: [frame(minute(29), 1)] } },
            })

            await run()

            expect(failures(store)).toEqual([['g1', 0]])
        })
    })

    test('holds the cursor when the stored history cannot be read, so the same frames are diffed again', async () => {
        const { run, followed, cursor } = setup({
            stored: {
                [ESPORTS_KEYS.eventGames]: [ref('g1')],
                [ESPORTS_KEYS.eventCursor('g1')]: cursorAt(minute(20)),
                [ESPORTS_KEYS.events('g1')]: { not: 'a list' },
            },
            latestWindows: { g1: { frames: [frame(minute(21), 1)] } },
        })

        await run()

        expect(cursor('g1')?.frameAt).toBe(minute(20))
        expect(followed()).toEqual(['g1'])
    })
})

function cursorAt(frameAt: string): GameEventCursor {
    return {
        startedAt: minute(0),
        frameAt,
        frameState: 'in_game',
        pausedMs: 0,
        nextId: 1,
        totalKills: 0,
        players: {},
        teams: {
            blue: { towers: 0, inhibitors: 0, barons: 0, dragons: 0, isAced: false },
            red: { towers: 0, inhibitors: 0, barons: 0, dragons: 0, isAced: false },
        },
    }
}
