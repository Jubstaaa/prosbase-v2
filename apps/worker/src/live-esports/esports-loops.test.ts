import { afterEach, beforeEach, describe, expect, jest, test } from 'bun:test'
import { ESPORTS_KEYS } from '@prosbase/lolesports'
import type { EsportsEvent } from '@prosbase/shared'
import { recordPublishedSeries, startEsportsLoops } from './esports-loops.ts'
import type { EsportsTasks } from './esports-loops.ts'

const SECOND = 1000
const MINUTE = 60 * SECOND
const HOUR = 60 * MINUTE

// Lets the runs a timer started, and the guard clearing after them, settle.
// Awaiting a real macrotask (setImmediate) under Bun's fake timers stops later timer callbacks
// from draining microtasks, so this flushes a generous number of ticks instead: far more hops
// than any chain here takes.
async function settle() {
    for (let i = 0; i < 100; i++) await Promise.resolve()
}

async function advance(ms: number) {
    await settle()
    jest.advanceTimersByTime(ms)
    await settle()
}

const store = {
    get: () => Promise.reject(new Error('tasks are injected')),
    set: () => Promise.reject(new Error('tasks are injected')),
}

function countingTasks() {
    const runs: Record<keyof EsportsTasks, number> = { schedule: 0, live: 0, catalog: 0, recorder: 0, winModel: 0 }
    const task = (name: keyof EsportsTasks) => () => Promise.resolve(void runs[name]++)
    const tasks: EsportsTasks = {
        schedule: task('schedule'),
        live: task('live'),
        catalog: task('catalog'),
        recorder: task('recorder'),
        winModel: task('winModel'),
    }
    return { runs, tasks }
}

describe('startEsportsLoops', () => {
    beforeEach(() => jest.useFakeTimers())
    afterEach(() => jest.useRealTimers())

    test('runs every enabled task at once on start', async () => {
        const { runs, tasks } = countingTasks()

        const loops = startEsportsLoops(store, { recording: true }, tasks)
        await loops.stop()

        expect(runs).toEqual({ schedule: 1, live: 1, catalog: 1, recorder: 1, winModel: 1 })
    })

    test('polls live games every 10 s, the schedule every minute and the catalog every 6 hours', async () => {
        const { runs, tasks } = countingTasks()
        const loops = startEsportsLoops(store, { recording: false }, tasks)

        await advance(MINUTE)
        expect(runs).toMatchObject({ live: 7, schedule: 2, catalog: 1 })

        await advance(6 * HOUR - MINUTE)
        await loops.stop()
        expect(runs).toMatchObject({ live: 1 + 6 * 360, schedule: 1 + 6 * 60, catalog: 2 })
    })

    test('records finished series every 10 minutes and checks the win model daily', async () => {
        const { runs, tasks } = countingTasks()
        const loops = startEsportsLoops(store, { recording: true }, tasks)

        await advance(10 * MINUTE)
        expect(runs).toMatchObject({ recorder: 2, winModel: 1 })

        await advance(24 * HOUR - 10 * MINUTE)
        await loops.stop()
        expect(runs).toMatchObject({ recorder: 1 + 24 * 6, winModel: 2 })
    })

    // Review environments read production data and must not write to its database.
    test('never records or retrains when recording is off', async () => {
        const { runs, tasks } = countingTasks()
        const loops = startEsportsLoops(store, { recording: false }, tasks)

        await advance(24 * HOUR)
        await loops.stop()

        expect(runs).toMatchObject({ recorder: 0, winModel: 0 })
    })

    test('stop ends every loop', async () => {
        const { runs, tasks } = countingTasks()
        const loops = startEsportsLoops(store, { recording: true }, tasks)

        await loops.stop()
        await advance(24 * HOUR)

        expect(runs).toEqual({ schedule: 1, live: 1, catalog: 1, recorder: 1, winModel: 1 })
    })
})

describe('recordPublishedSeries', () => {
    const storeWith = (stored: Record<string, unknown>) => ({
        get: (key: string) => Promise.resolve(key in stored ? JSON.stringify(stored[key]) : null),
        set: () => Promise.reject(new Error('the recorder task only reads the schedule')),
    })
    const event = (matchId: string): EsportsEvent => ({
        matchId,
        startTime: '2026-11-01T10:00:00Z',
        state: 'completed',
        blockName: null,
        league: { slug: 'lck', name: 'LCK', image: null },
        bestOf: 3,
        teams: [],
        streams: [],
    })

    function recorder() {
        const calls: { matchIds: string[]; gameBudget: number }[] = []
        const record = (events: EsportsEvent[], gameBudget: number) => {
            calls.push({ matchIds: events.map((series) => series.matchId), gameBudget })
            return Promise.resolve(events.length)
        }
        return { calls, record }
    }

    test('hands the recorder the recent series of the published schedule', async () => {
        const recent = [event('s1'), event('s2')]
        const schedule = { leagues: [], live: [event('live')], upcoming: [], recent, updatedAt: '2026-11-01T12:00:00Z' }
        const { calls, record } = recorder()

        const recorded = await recordPublishedSeries(storeWith({ [ESPORTS_KEYS.schedule]: schedule }), record)

        expect(recorded).toBe(2)
        expect(calls).toEqual([{ matchIds: ['s1', 's2'], gameBudget: 6 }])
    })

    test('records nothing before a schedule has been published', async () => {
        const { calls, record } = recorder()

        expect(await recordPublishedSeries(storeWith({}), record)).toBe(0)
        expect(calls).toEqual([])
    })
})
