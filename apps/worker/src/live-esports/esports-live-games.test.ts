import type {
    FeedResult,
    GameEventCursor,
    LiveGameRef,
    RawWindow,
    RawWindowFrame,
    SnapshotResult,
} from '@prosbase/lolesports'
import type {
    EsportsGameEvent,
    EsportsGameSnapshot,
    EsportsSide,
} from '@prosbase/shared/esports'

import { ESPORTS_KEYS } from '@prosbase/lolesports'
import {
    afterEach,
    beforeEach,
    describe,
    expect,
    mock,
    spyOn,
    test,
} from 'bun:test'

import type { LiveGamesDeps } from './esports-live-games.ts'

import { createLogger } from '../runtime/logger.ts'
import { LIVE_GAMES_LOOP, pollLiveGames } from './esports-live-games.ts'

const log = createLogger(LIVE_GAMES_LOOP)
const NOW = Date.parse('2026-11-21T12:00:00Z')
const DAY_S = 24 * 60 * 60

beforeEach(() => {
    spyOn(log, 'warn').mockImplementation(() => undefined)
})
afterEach(() => mock.restore())

function memoryStore(initial: Record<string, unknown> = {}) {
    const entries = new Map(
        Object.entries(initial).map(([key, value]) => [
            key,
            { ttl: 0, value: JSON.stringify(value) },
        ])
    )
    return {
        entries,
        get: (key: string) => Promise.resolve(entries.get(key)?.value ?? null),
        read: (key: string): unknown => {
            const entry = entries.get(key)
            return entry ? (JSON.parse(entry.value) as unknown) : undefined
        },
        set: (key: string, value: string, _mode: 'EX', ttl: number) => {
            entries.set(key, { ttl, value })
            return Promise.resolve('OK')
        },
        ttlOf: (key: string) => entries.get(key)?.ttl,
    }
}

const ok = <T>(data: T): FeedResult<T> => ({ data, status: 'ok' })
const ref = (gameId: string): LiveGameRef => ({
    gameId,
    matchId: `match-${gameId}`,
    teamCodes: {},
})

const minute = (n: number) => new Date(NOW - (30 - n) * 60_000).toISOString()

function frame(
    at: string,
    blueTowers = 0,
    gameState = 'in_game'
): RawWindowFrame {
    return {
        blueTeam: { towers: blueTowers },
        gameState,
        redTeam: { towers: 0 },
        rfc460Timestamp: at,
    }
}

const side = (teamId: string): EsportsSide => ({
    barons: 0,
    dragons: [],
    gold: 0,
    inhibitors: 0,
    kills: 0,
    players: [],
    teamId,
    towers: 0,
})
const gameSnapshot: EsportsGameSnapshot = {
    blue: side('blue-team'),
    frameState: 'in_game',
    frameTime: minute(10),
    hasStats: true,
    patch: '16.22',
    red: side('red-team'),
}
const snapshot = (window?: RawWindow): SnapshotResult => ({
    snapshot: gameSnapshot,
    status: 'ok',
    ...(window === undefined ? {} : { window }),
})

interface Scenario {
    failingFirstWindows?: string[]
    firstWindows?: Record<string, RawWindow>
    latestWindows?: Record<string, RawWindow>
    snapshots?: Record<string, SnapshotResult>
    stored?: Record<string, unknown>
}

function setup({
    failingFirstWindows = [],
    firstWindows = {},
    latestWindows = {},
    snapshots = {},
    stored = {},
}: Scenario = {}) {
    const store = memoryStore(stored)

    const windowCalls: string[] = []
    const deps: LiveGamesDeps = {
        fetchLatestWindow: gameId => {
            windowCalls.push(gameId)
            return Promise.resolve(
                latestWindows[gameId]
                    ? ok(latestWindows[gameId])
                    : { status: 'empty' }
            )
        },
        fetchWindow: gameId => {
            windowCalls.push(gameId)
            if (failingFirstWindows.includes(gameId))
                return Promise.reject(new Error('socket hang up'))
            return Promise.resolve(
                firstWindows[gameId]
                    ? ok(firstWindows[gameId])
                    : { status: 'empty' }
            )
        },
        loadGameSnapshot: gameId =>
            Promise.resolve(snapshots[gameId] ?? { status: 'empty' }),
        now: () => NOW,
    }
    const run = () => pollLiveGames(store, deps)
    const followed = () =>
        (store.read(ESPORTS_KEYS.eventGames) as LiveGameRef[] | undefined)?.map(
            game => game.gameId
        )
    const events = (gameId: string) =>
        store.read(ESPORTS_KEYS.events(gameId)) as
            EsportsGameEvent[] | undefined
    const cursor = (gameId: string) =>
        store.read(ESPORTS_KEYS.eventCursor(gameId)) as
            GameEventCursor | undefined
    return { cursor, events, followed, run, store, windowCalls }
}

describe('pollLiveGames', () => {
    test('publishes a snapshot of every live game', async () => {
        const { run, store } = setup({
            snapshots: { g1: snapshot(), g2: { status: 'empty' } },
            stored: { [ESPORTS_KEYS.liveGames]: [ref('g1'), ref('g2')] },
        })

        await run()

        expect(store.read(ESPORTS_KEYS.liveSnapshot('g1'))).toEqual(
            gameSnapshot
        )
        expect(store.ttlOf(ESPORTS_KEYS.liveSnapshot('g1'))).toBe(3 * 60)
        expect(store.entries.has(ESPORTS_KEYS.liveSnapshot('g2'))).toBe(false)
    })

    test('logs a game whose snapshot failed and still follows its events', async () => {
        const { followed, run } = setup({
            firstWindows: { g1: { frames: [frame(minute(0))] } },
            latestWindows: { g1: { frames: [frame(minute(25))] } },
            snapshots: { g1: { reason: '502', status: 'error' } },
            stored: { [ESPORTS_KEYS.liveGames]: [ref('g1')] },
        })

        await run()

        expect(log.warn).toHaveBeenCalledWith({ gameId: 'g1' }, 'Game g1: 502')
        expect(followed()).toEqual(['g1'])
    })

    test('starts a new game from its first frame and records what changed since', async () => {
        const latest = { frames: [frame(minute(24)), frame(minute(25), 1)] }
        const { cursor, events, followed, run, store } = setup({
            firstWindows: { g1: { frames: [frame(minute(0))] } },
            snapshots: { g1: snapshot(latest) },
            stored: { [ESPORTS_KEYS.liveGames]: [ref('g1')] },
        })

        await run()

        expect(
            events('g1')?.map(event => ({
                gameSeconds: event.gameSeconds,
                side: event.side,
                type: event.type,
            }))
        ).toEqual([{ gameSeconds: 25 * 60, side: 'blue', type: 'tower' }])
        expect(cursor('g1')).toMatchObject({
            frameAt: minute(25),
            startedAt: minute(0),
        })
        expect(store.ttlOf(ESPORTS_KEYS.eventCursor('g1'))).toBe(14 * DAY_S)
        expect(followed()).toEqual(['g1'])
    })

    test('keeps following a game that left the schedule until its feed settles', async () => {
        const { events, followed, run } = setup({
            latestWindows: {
                ended: { frames: [frame(minute(29), 1, 'finished')] },
                ending: { frames: [frame(minute(29), 2)] },
            },
            stored: {
                [ESPORTS_KEYS.eventCursor('ended')]: cursorAt(minute(20)),
                [ESPORTS_KEYS.eventCursor('ending')]: cursorAt(minute(20)),
                [ESPORTS_KEYS.eventGames]: [ref('ending'), ref('ended')],
            },
        })

        await run()

        expect(followed()).toEqual(['ending'])
        expect(events('ended')).toHaveLength(1)
    })

    test('drops a game whose stats are switched off', async () => {
        const { cursor, followed, run } = setup({
            snapshots: { g1: snapshot() },
            stored: { [ESPORTS_KEYS.liveGames]: [ref('g1')] },
        })

        await run()

        expect(followed()).toEqual([])
        expect(cursor('g1')).toBeUndefined()
    })

    test('keeps following a game whose recording failed, so the next poll retries it', async () => {
        const { followed, run } = setup({
            failingFirstWindows: ['g1'],
            snapshots: { g1: snapshot({ frames: [frame(minute(10))] }) },
            stored: { [ESPORTS_KEYS.liveGames]: [ref('g1')] },
        })

        await run()

        expect(followed()).toEqual(['g1'])
        expect(log.warn).toHaveBeenCalledWith(
            expect.objectContaining({ gameId: 'g1' }),
            'Recording events for game g1 failed'
        )
    })

    describe('a game whose recording keeps failing', () => {
        const failures = (store: { read: (key: string) => unknown }) =>
            (
                store.read(ESPORTS_KEYS.eventGames) as
                    undefined | { gameId: string; recordingFailures?: number }[]
            )?.map(game => [game.gameId, game.recordingFailures ?? 0])

        test('counts each consecutive failure on the followed game', async () => {
            const { run, store } = setup({
                failingFirstWindows: ['g1'],
                stored: {
                    [ESPORTS_KEYS.eventGames]: [
                        { ...ref('g1'), recordingFailures: 4 },
                    ],
                },
            })

            await run()

            expect(failures(store)).toEqual([['g1', 5]])
        })

        test('is dropped once it has failed 90 times in a row', async () => {
            const { followed, run } = setup({
                failingFirstWindows: ['g1'],
                stored: {
                    [ESPORTS_KEYS.eventGames]: [
                        { ...ref('g1'), recordingFailures: 89 },
                    ],
                },
            })

            await run()

            expect(followed()).toEqual([])
            expect(log.warn).toHaveBeenCalledWith(
                { failures: 90, gameId: 'g1' },
                'Giving up on events for game g1 after 90 failed polls'
            )
        })

        test('keeps its count while it is also live, so being on the schedule does not reset it', async () => {
            const { run, store } = setup({
                failingFirstWindows: ['g1'],
                stored: {
                    [ESPORTS_KEYS.eventGames]: [
                        { ...ref('g1'), recordingFailures: 10 },
                    ],
                    [ESPORTS_KEYS.liveGames]: [ref('g1')],
                },
            })

            await run()

            expect(failures(store)).toEqual([['g1', 11]])
        })

        test('stays given up while the schedule still lists the game as live', async () => {
            const { run, store, windowCalls } = setup({
                failingFirstWindows: ['g1'],
                stored: {
                    [ESPORTS_KEYS.eventGames]: [
                        { ...ref('g1'), recordingFailures: 89 },
                    ],
                    [ESPORTS_KEYS.liveGames]: [ref('g1')],
                },
            })

            await run()
            const callsWhenGivingUp = windowCalls.length
            await run()

            expect(windowCalls).toHaveLength(callsWhenGivingUp)
            expect(failures(store)).toEqual([['g1', 90]])
        })

        test('is forgotten once it has left the live schedule', async () => {
            const { followed, run, windowCalls } = setup({
                stored: {
                    [ESPORTS_KEYS.eventGames]: [
                        { ...ref('g1'), recordingFailures: 90 },
                    ],
                    [ESPORTS_KEYS.liveGames]: [],
                },
            })

            await run()

            expect(followed()).toEqual([])
            expect(windowCalls).toEqual([])
        })

        test('starts counting afresh after a poll that records', async () => {
            const { run, store } = setup({
                latestWindows: { g1: { frames: [frame(minute(29), 1)] } },
                stored: {
                    [ESPORTS_KEYS.eventCursor('g1')]: cursorAt(minute(20)),
                    [ESPORTS_KEYS.eventGames]: [
                        { ...ref('g1'), recordingFailures: 50 },
                    ],
                },
            })

            await run()

            expect(failures(store)).toEqual([['g1', 0]])
        })
    })

    test('holds the cursor when the stored history cannot be read, so the same frames are diffed again', async () => {
        const { cursor, followed, run } = setup({
            latestWindows: { g1: { frames: [frame(minute(21), 1)] } },
            stored: {
                [ESPORTS_KEYS.eventCursor('g1')]: cursorAt(minute(20)),
                [ESPORTS_KEYS.eventGames]: [ref('g1')],
                [ESPORTS_KEYS.events('g1')]: { not: 'a list' },
            },
        })

        await run()

        expect(cursor('g1')?.frameAt).toBe(minute(20))
        expect(followed()).toEqual(['g1'])
    })
})

function cursorAt(frameAt: string): GameEventCursor {
    return {
        frameAt,
        frameState: 'in_game',
        nextId: 1,
        pausedMs: 0,
        players: {},
        startedAt: minute(0),
        teams: {
            blue: {
                barons: 0,
                dragons: 0,
                inhibitors: 0,
                isAced: false,
                towers: 0,
            },
            red: {
                barons: 0,
                dragons: 0,
                inhibitors: 0,
                isAced: false,
                towers: 0,
            },
        },
        totalKills: 0,
    }
}
