import type { EsportsEvent } from '@prosbase/shared/esports'

import { ESPORTS_KEYS } from '@prosbase/lolesports'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'

import type { EsportsTasks } from './esports-loops.ts'

import { recordPublishedSeries, startEsportsLoops } from './esports-loops.ts'

const SECOND = 1000
const MINUTE = 60 * SECOND
const HOUR = 60 * MINUTE

async function advance(ms: number) {
    await settle()
    await vi.advanceTimersByTimeAsync(ms)
    await settle()
}

async function settle() {
    for (let i = 0; i < 100; i++) await Promise.resolve()
}

const store = {
    get: () => Promise.reject(new Error('tasks are injected')),
    set: () => Promise.reject(new Error('tasks are injected')),
}

function countingTasks() {
    const runs: Record<keyof EsportsTasks, number> = {
        catalog: 0,
        live: 0,
        recorder: 0,
        schedule: 0,
        winModel: 0,
    }
    const task = (name: keyof EsportsTasks) => () => {
        runs[name]++
        return Promise.resolve()
    }
    const tasks: EsportsTasks = {
        catalog: task('catalog'),
        live: task('live'),
        recorder: task('recorder'),
        schedule: task('schedule'),
        winModel: task('winModel'),
    }
    return { runs, tasks }
}

describe('startEsportsLoops', () => {
    beforeEach(() => vi.useFakeTimers())
    afterEach(() => vi.useRealTimers())

    test('runs every enabled task at once on start', async () => {
        const { runs, tasks } = countingTasks()

        const loops = startEsportsLoops(store, { recording: true }, tasks)
        await loops.stop()

        expect(runs).toEqual({
            catalog: 1,
            live: 1,
            recorder: 1,
            schedule: 1,
            winModel: 1,
        })
    })

    test('polls live games every 10 s, the schedule every minute and the catalog every 6 hours', async () => {
        const { runs, tasks } = countingTasks()
        const loops = startEsportsLoops(store, { recording: false }, tasks)

        await advance(MINUTE)
        expect(runs).toMatchObject({ catalog: 1, live: 7, schedule: 2 })

        await advance(6 * HOUR - MINUTE)
        await loops.stop()
        expect(runs).toMatchObject({
            catalog: 2,
            live: 1 + 6 * 360,
            schedule: 1 + 6 * 60,
        })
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

        expect(runs).toEqual({
            catalog: 1,
            live: 1,
            recorder: 1,
            schedule: 1,
            winModel: 1,
        })
    })
})

describe('recordPublishedSeries', () => {
    const storeWith = (stored: Record<string, unknown>) => ({
        get: (key: string) =>
            Promise.resolve(key in stored ? JSON.stringify(stored[key]) : null),
        set: () =>
            Promise.reject(
                new Error('the recorder task only reads the schedule')
            ),
    })
    const event = (matchId: string): EsportsEvent => ({
        bestOf: 3,
        blockName: null,
        league: { image: null, name: 'LCK', slug: 'lck' },
        matchId,
        startTime: '2026-11-01T10:00:00Z',
        state: 'completed',
        streams: [],
        teams: [],
    })

    function recorder() {
        const calls: { gameBudget: number; matchIds: string[] }[] = []
        const record = (events: EsportsEvent[], gameBudget: number) => {
            calls.push({
                gameBudget,
                matchIds: events.map(series => series.matchId),
            })
            return Promise.resolve(events.length)
        }
        return { calls, record }
    }

    test('hands the recorder the recent series of the published schedule', async () => {
        const recent = [event('s1'), event('s2')]
        const schedule = {
            leagues: [],
            live: [event('live')],
            recent,
            upcoming: [],
            updatedAt: '2026-11-01T12:00:00Z',
        }
        const { calls, record } = recorder()

        const recorded = await recordPublishedSeries(
            storeWith({ [ESPORTS_KEYS.schedule]: schedule }),
            record
        )

        expect(recorded).toBe(2)
        expect(calls).toEqual([{ gameBudget: 6, matchIds: ['s1', 's2'] }])
    })

    test('records nothing before a schedule has been published', async () => {
        const { calls, record } = recorder()

        expect(await recordPublishedSeries(storeWith({}), record)).toBe(0)
        expect(calls).toEqual([])
    })
})
