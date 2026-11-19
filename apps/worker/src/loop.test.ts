import { afterEach, beforeEach, describe, expect, spyOn, test } from 'bun:test'
import { createLogger } from './logger.ts'
import { startGuardedLoop } from './loop.ts'

describe('startGuardedLoop', () => {
    let errorLog: ReturnType<typeof spyOn>
    let debugLog: ReturnType<typeof spyOn>

    beforeEach(() => {
        errorLog = spyOn(createLogger('Test'), 'error')
        debugLog = spyOn(createLogger('Test'), 'debug')
    })

    afterEach(() => {
        errorLog.mockRestore()
        debugLog.mockRestore()
    })

    test('runs at once when no startup delay is given, then on every interval', async () => {
        const received: unknown[][] = []
        const loop = startGuardedLoop({ name: 'Test', intervalMs: 5, run: async (...args: unknown[]) => void received.push(args) })

        expect(received).toHaveLength(1)
        await Bun.sleep(30)
        await loop.stop()

        expect(received.length).toBeGreaterThan(1)
        // Tasks such as runStatsSync take optional arguments that must stay unset.
        expect(received.every((args) => args.length === 0)).toBe(true)
    })

    test('holds the first run back by the startup delay', async () => {
        let runs = 0
        const loop = startGuardedLoop({ name: 'Test', intervalMs: 60_000, startupDelayMs: 15, run: async () => void runs++ })

        expect(runs).toBe(0)
        await Bun.sleep(40)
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

        await Bun.sleep(25)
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
            run: async () => {
                runs++
                throw new Error('wiki is down')
            },
        })

        await Bun.sleep(25)
        await loop.stop()

        expect(runs).toBeGreaterThan(1)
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

        await Bun.sleep(25)
        await loop.stop()

        expect(runs).toBeGreaterThan(1)
    })

    test('stop cancels a startup run that has not begun', async () => {
        let runs = 0
        const loop = startGuardedLoop({ name: 'Test', intervalMs: 5, startupDelayMs: 5, run: async () => void runs++ })

        await loop.stop()
        await Bun.sleep(25)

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
        await Bun.sleep(10)
        expect(finished).toBe(false)

        gate.resolve()
        await stopped
        expect(finished).toBe(true)

        await Bun.sleep(15)
        expect(runs).toBe(1)
    })
})
