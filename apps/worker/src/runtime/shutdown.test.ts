import {
    afterEach,
    beforeEach,
    describe,
    expect,
    type Mock,
    spyOn,
    test,
} from 'bun:test'

import { createLogger } from './logger.ts'
import { runShutdown } from './shutdown.ts'

describe('runShutdown', () => {
    const log = createLogger('shutdown')
    let errorLog: Mock<typeof log.error>

    beforeEach(() => {
        errorLog = spyOn(log, 'error')
    })

    afterEach(() => {
        errorLog.mockRestore()
    })

    test('runs the steps in order, each only after the one before has finished', async () => {
        const order: string[] = []

        await runShutdown([
            async () => {
                await Bun.sleep(10)
                order.push('work drained')
            },
            () => void order.push('connections closed'),
        ])

        expect(order).toEqual(['work drained', 'connections closed'])
    })

    test('a step that fails is logged and the remaining steps still run', async () => {
        let closed = false

        await runShutdown([
            () => Promise.reject(new Error('worker would not close')),
            () => void (closed = true),
        ])

        expect(closed).toBe(true)
        expect(errorLog.mock.calls[0]![1]).toBe('Shutdown step failed')
    })

    test('gives up on a step that hangs once the time limit passes', async () => {
        const started = Date.now()

        await runShutdown([() => new Promise(() => {})], 20)

        expect(Date.now() - started).toBeLessThan(1000)
        expect(errorLog.mock.calls[0]![1]).toContain(
            'Shutdown did not finish within 20ms'
        )
    })
})
