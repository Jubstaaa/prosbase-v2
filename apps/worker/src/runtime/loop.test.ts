import { afterEach, beforeEach, describe, expect, jest, spyOn, test, type Mock } from 'bun:test'
import { createLogger } from './logger.ts'
import { startGuardedLoop } from './loop.ts'

// Lets the promise callbacks a timer started (a run, its `finally`) settle before asserting.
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

describe('startGuardedLoop', () => {
    const log = createLogger('Test')
    let errorLog: Mock<typeof log.error>
    let debugLog: Mock<typeof log.debug>

    beforeEach(() => {
        jest.useFakeTimers()
        errorLog = spyOn(log, 'error')
        debugLog = spyOn(log, 'debug')
    })

    afterEach(() => {
        jest.useRealTimers()
        errorLog.mockRestore()
        debugLog.mockRestore()
    })

    test('runs at once when no startup delay is given, then on every interval', async () => {
        const received: unknown[][] = []
        const loop = startGuardedLoop({
            name: 'Test',
            intervalMs: 5,
            run: (...args: unknown[]) => Promise.resolve(void received.push(args)),
        })

        expect(received).toHaveLength(1)
        await advance(5)
        await advance(5)
        await loop.stop()

        expect(received).toHaveLength(3)
        // Tasks such as runStatsSync take optional arguments that must stay unset.
        expect(received.every((args) => args.length === 0)).toBe(true)
    })

    test('holds the first run back by the startup delay', async () => {
        let runs = 0
        const loop = startGuardedLoop({ name: 'Test', intervalMs: 60_000, startupDelayMs: 15, run: () => Promise.resolve(void runs++) })

        await advance(14)
        expect(runs).toBe(0)
        await advance(1)
        await loop.stop()

        expect(runs).toBe(1)
    })

    test('skips a tick while the previous run is still going', async () => {
        let runs = 0
        const gate = Promise.withResolvers<void>()
        const loop = startGuardedLoop({
            name: 'Test',
            intervalMs: 2,
            run: () => {
                runs++
                return gate.promise
            },
        })

        await advance(10)
        expect(runs).toBe(1)
        expect(debugLog).toHaveBeenCalledWith({ trigger: 'interval' }, 'Skip interval, already running')

        gate.resolve()
        await loop.stop()
    })

    test('a failed run is logged and does not end the loop', async () => {
        let runs = 0
        const loop = startGuardedLoop({
            name: 'Test',
            intervalMs: 2,
            run: () => {
                runs++
                return Promise.reject(new Error('wiki is down'))
            },
        })

        await advance(2)
        await advance(2)
        await loop.stop()

        expect(runs).toBe(3)
        expect(errorLog.mock.calls[0]![1]).toBe('Run failed')
        expect((errorLog.mock.calls[0]![0] as { err: Error }).err.message).toBe('wiki is down')
    })

    test('a run that throws before its first await does not leave the loop stuck', async () => {
        let runs = 0
        const loop = startGuardedLoop({
            name: 'Test',
            intervalMs: 2,
            run: () => {
                runs++
                throw new Error('threw synchronously')
            },
        })

        await advance(2)
        await advance(2)
        await loop.stop()

        expect(runs).toBe(3)
    })

    test('stop cancels a startup run that has not begun', async () => {
        let runs = 0
        const loop = startGuardedLoop({ name: 'Test', intervalMs: 5, startupDelayMs: 5, run: () => Promise.resolve(void runs++) })

        await loop.stop()
        await advance(25)

        expect(runs).toBe(0)
    })

    test('stop waits for the run in flight and starts no further one', async () => {
        let runs = 0
        let finished = false
        const gate = Promise.withResolvers<void>()
        const loop = startGuardedLoop({
            name: 'Test',
            intervalMs: 2,
            run: async () => {
                runs++
                await gate.promise
                finished = true
            },
        })

        const stopped = loop.stop()
        await advance(10)
        expect(finished).toBe(false)

        gate.resolve()
        await stopped
        expect(finished).toBe(true)

        await advance(15)
        expect(runs).toBe(1)
    })
})
