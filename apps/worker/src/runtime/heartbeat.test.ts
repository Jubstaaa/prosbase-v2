import { afterEach, describe, expect, jest, mock, spyOn, test } from 'bun:test'
import { beat, beatReporter, startHeartbeat } from './heartbeat.ts'
import { createLogger } from './logger.ts'
import type { BeatResult } from './heartbeat.ts'

const okRedis = { ping: () => Promise.resolve('PONG') }
const worker = (name: string, running: boolean) => ({ name, isRunning: () => running })

// A timed-out ping reaches the caller through several promise hops (the race, beat's catch,
// the caller's then), so one tick is not enough to show it has not happened yet.
// Awaiting a real macrotask (setImmediate) under Bun's fake timers stops later timer callbacks
// from draining microtasks, so this flushes a generous number of ticks instead: far more hops
// than any chain here takes.
async function settle() {
    for (let i = 0; i < 100; i++) await Promise.resolve()
}

describe('beat', () => {
    test('writes the current time when Redis answers and the workers run', async () => {
        const write = mock((_file: string, _contents: string) => Promise.resolve())
        const before = Date.now()

        expect(await beat({ redis: okRedis, workers: [worker('leaderboard-update', true)], file: '/tmp/hb', write })).toEqual({
            written: true,
        })

        const [file, contents] = write.mock.calls[0]!
        expect(file).toBe('/tmp/hb')
        expect(Number(contents)).toBeGreaterThanOrEqual(before)
    })

    test('skips the write and names the workers that have stopped', async () => {
        const write = mock(() => Promise.resolve())
        const workers = [worker('leaderboard-update', true), worker('summoner-refresh', false), worker('stream-status', false)]

        expect(await beat({ redis: okRedis, workers, write })).toEqual({
            written: false,
            reason: 'worker-stopped',
            workers: ['summoner-refresh', 'stream-status'],
        })
        expect(write).not.toHaveBeenCalled()
    })

    test('reports a heartbeat file it could not write', async () => {
        const full = new Error('ENOSPC: no space left on device')

        expect(await beat({ redis: okRedis, write: () => Promise.reject(full) })).toEqual({
            written: false,
            reason: 'write-failed',
            err: full,
        })
    })

    test('skips the write when Redis fails', async () => {
        const write = mock(() => Promise.resolve())
        const closed = new Error('Connection is closed.')
        const redis = { ping: () => Promise.reject(closed) }

        expect(await beat({ redis, write })).toEqual({ written: false, reason: 'redis-unreachable', err: closed })
        expect(write).not.toHaveBeenCalled()
    })

    // ioredis queues commands while it reconnects, so a ping can hang instead of failing.
    test('skips the write when Redis does not answer in time', async () => {
        jest.useFakeTimers()
        try {
            const write = mock(() => Promise.resolve())
            const redis = { ping: () => new Promise(() => {}) }
            let result: BeatResult | undefined
            const beating = beat({ redis, write }).then((value) => (result = value))

            jest.advanceTimersByTime(4_999)
            await settle()
            expect(result).toBeUndefined()

            jest.advanceTimersByTime(1)
            await beating

            expect(result).toMatchObject({ written: false, reason: 'redis-unreachable' })
            expect(write).not.toHaveBeenCalled()
        } finally {
            jest.useRealTimers()
        }
    })
})

describe('beatReporter', () => {
    function fakeLog() {
        const lines: { level: string; fields: unknown }[] = []
        const at = (level: string) => (fields: unknown) => void lines.push({ level, fields })
        return { lines, log: { error: at('error'), warn: at('warn'), info: at('info') } }
    }
    const pingError = new Error('Connection is closed.')

    function clock() {
        let now = 0
        return { now: () => now, advance: (ms: number) => void (now += ms) }
    }

    // A beat every 30 s: an outage logged on every beat would bury everything else.
    test('says why the heartbeat stopped once per outage and, when it is back, after what and how long', () => {
        const { lines, log } = fakeLog()
        const time = clock()
        const report = beatReporter(log, time.now)

        report({ written: false, reason: 'redis-unreachable', err: pingError })
        time.advance(30_000)
        report({ written: false, reason: 'redis-unreachable', err: pingError })
        time.advance(30_000)
        report({ written: true })
        report({ written: true })

        expect(lines).toEqual([
            { level: 'warn', fields: { reason: 'redis-unreachable', err: pingError } },
            { level: 'info', fields: { after: 'redis-unreachable', outageMs: 60_000 } },
        ])
    })

    // A stopped consumer does not come back by itself, unlike a Redis blip.
    test('reports stopped workers as an error, by name', () => {
        const { lines, log } = fakeLog()

        beatReporter(log)({ written: false, reason: 'worker-stopped', workers: ['summoner-refresh'] })

        expect(lines).toEqual([{ level: 'error', fields: { reason: 'worker-stopped', workers: ['summoner-refresh'] } }])
    })

    test('reports a change of cause during an outage and names the last one on recovery', () => {
        const { lines, log } = fakeLog()
        const time = clock()
        const report = beatReporter(log, time.now)
        const full = new Error('ENOSPC')

        report({ written: false, reason: 'redis-unreachable', err: pingError })
        time.advance(30_000)
        report({ written: false, reason: 'write-failed', err: full })
        report({ written: false, reason: 'write-failed', err: full })
        time.advance(30_000)
        report({ written: true })

        expect(lines).toEqual([
            { level: 'warn', fields: { reason: 'redis-unreachable', err: pingError } },
            { level: 'warn', fields: { reason: 'write-failed', err: full } },
            { level: 'info', fields: { after: 'write-failed', outageMs: 60_000 } },
        ])
    })
})

describe('startHeartbeat', () => {
    afterEach(() => mock.restore())

    test('sends a heartbeat file it cannot write through the outage reporter', async () => {
        const warn = spyOn(createLogger('heartbeat'), 'warn').mockImplementation(() => undefined)
        const full = new Error('ENOSPC: no space left on device')

        const stop = startHeartbeat({ redis: okRedis, write: () => Promise.reject(full) })
        await settle()
        stop()

        expect(warn.mock.calls.map(([fields]) => fields)).toEqual([{ reason: 'write-failed', err: full }])
    })
})
