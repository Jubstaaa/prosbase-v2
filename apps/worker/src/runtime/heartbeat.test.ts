import { describe, expect, jest, mock, test } from 'bun:test'
import { beat } from './heartbeat.ts'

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

        expect(await beat({ redis: okRedis, isRunning: () => true, file: '/tmp/hb', write })).toBe(true)

        const [file, contents] = write.mock.calls[0]!
        expect(file).toBe('/tmp/hb')
        expect(Number(contents)).toBeGreaterThanOrEqual(before)
    })

    test('skips the write when a worker has stopped', async () => {
        const write = mock(() => Promise.resolve())

        expect(await beat({ redis: okRedis, isRunning: () => false, write })).toBe(false)
        expect(write).not.toHaveBeenCalled()
    })

    test('skips the write when Redis fails', async () => {
        const write = mock(() => Promise.resolve())
        const redis = { ping: () => Promise.reject(new Error('Connection is closed.')) }

        expect(await beat({ redis, write })).toBe(false)
        expect(write).not.toHaveBeenCalled()
    })

    // ioredis queues commands while it reconnects, so a ping can hang instead of failing.
    test('skips the write when Redis does not answer in time', async () => {
        jest.useFakeTimers()
        try {
            const write = mock(() => Promise.resolve())
            const redis = { ping: () => new Promise(() => {}) }
            let result: boolean | undefined
            const beating = beat({ redis, write }).then((value) => (result = value))

            jest.advanceTimersByTime(4_999)
            await settle()
            expect(result).toBeUndefined()

            jest.advanceTimersByTime(1)
            await beating

            expect(result).toBe(false)
            expect(write).not.toHaveBeenCalled()
        } finally {
            jest.useRealTimers()
        }
    })
})
