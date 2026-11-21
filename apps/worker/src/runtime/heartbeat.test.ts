import { describe, expect, jest, mock, test } from 'bun:test'
import { beat, beatReporter } from './heartbeat.ts'
import type { BeatResult } from './heartbeat.ts'

const okRedis = { ping: () => Promise.resolve('PONG') }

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

        expect(await beat({ redis: okRedis, isRunning: () => true, file: '/tmp/hb', write })).toEqual({ written: true })

        const [file, contents] = write.mock.calls[0]!
        expect(file).toBe('/tmp/hb')
        expect(Number(contents)).toBeGreaterThanOrEqual(before)
    })

    test('skips the write when a worker has stopped', async () => {
        const write = mock(() => Promise.resolve())

        expect(await beat({ redis: okRedis, isRunning: () => false, write })).toEqual({ written: false, reason: 'worker-stopped' })
        expect(write).not.toHaveBeenCalled()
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
        const lines: { level: string; fields: unknown; message: string }[] = []
        const at = (level: string) => (fields: unknown, message: string) => void lines.push({ level, fields, message })
        return { lines, log: { warn: at('warn'), info: at('info') } }
    }
    const pingError = new Error('Connection is closed.')

    // A beat every 30 s: an outage logged on every beat would bury everything else.
    test('says why the heartbeat stopped once per outage and once when it is back', () => {
        const { lines, log } = fakeLog()
        const report = beatReporter(log)

        report({ written: false, reason: 'redis-unreachable', err: pingError })
        report({ written: false, reason: 'redis-unreachable', err: pingError })
        report({ written: true })
        report({ written: true })

        expect(lines.map(({ level, fields }) => [level, fields])).toEqual([
            ['warn', { reason: 'redis-unreachable', err: pingError }],
            ['info', { after: 'redis-unreachable' }],
        ])
    })

    test('reports a change of reason during an outage', () => {
        const { lines, log } = fakeLog()
        const report = beatReporter(log)

        report({ written: false, reason: 'redis-unreachable', err: pingError })
        report({ written: false, reason: 'worker-stopped' })

        expect(lines.map(({ fields }) => fields)).toEqual([
            { reason: 'redis-unreachable', err: pingError },
            { reason: 'worker-stopped', err: undefined },
        ])
    })
})
