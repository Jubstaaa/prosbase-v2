import type { Worker } from 'bullmq'

import { EventEmitter } from 'node:events'
import {
    afterEach,
    beforeEach,
    describe,
    expect,
    type Mock,
    test,
    vi,
} from 'vitest'

import { createLogger } from './logger.ts'
import { logConnectionErrors, superviseWorkers } from './worker-events.ts'

describe('error listeners', () => {
    const workerLog = createLogger('match-process')
    const redisLog = createLogger('redis')
    let workerErrorLog: Mock<typeof workerLog.error>
    let redisErrorLog: Mock<typeof redisLog.error>

    beforeEach(() => {
        workerErrorLog = vi.spyOn(workerLog, 'error')
        redisErrorLog = vi.spyOn(redisLog, 'error')
    })

    afterEach(() => {
        workerErrorLog.mockRestore()
        redisErrorLog.mockRestore()
    })

    test('a worker error is logged under the worker name instead of being thrown', () => {
        const worker = Object.assign(new EventEmitter(), {
            name: 'match-process',
        })
        superviseWorkers([worker as unknown as Worker])
        const error = new Error('Connection is closed.')

        expect(() => worker.emit('error', error)).not.toThrow()
        expect(workerErrorLog).toHaveBeenCalledWith(
            { err: error },
            'Worker error'
        )
    })

    test('a failed job is logged with its id and the error, cause included', () => {
        const worker = Object.assign(new EventEmitter(), {
            name: 'match-process',
        })
        superviseWorkers([worker as unknown as Worker])
        const error = new Error('insert failed', {
            cause: new Error('deadlock detected'),
        })

        worker.emit('failed', { id: '42' }, error)

        expect(workerErrorLog).toHaveBeenCalledWith(
            { err: error, jobId: '42' },
            'Job 42 failed'
        )
    })

    test('job progress is logged at debug, below the default level', () => {
        const debugLog = vi.spyOn(createLogger('match-process'), 'debug')
        const infoLog = vi.spyOn(createLogger('match-process'), 'info')
        const worker = Object.assign(new EventEmitter(), {
            name: 'match-process',
        })
        superviseWorkers([worker as unknown as Worker])

        worker.emit('active', { id: '7' })
        worker.emit('completed', { id: '7' })

        expect(debugLog).toHaveBeenCalledTimes(2)
        expect(infoLog).not.toHaveBeenCalled()
        debugLog.mockRestore()
        infoLog.mockRestore()
    })

    test('supervising workers registers no signal handler of its own', () => {
        const before = process.listenerCount('SIGTERM')
        superviseWorkers([
            Object.assign(new EventEmitter(), {
                name: 'stream-status',
            }) as unknown as Worker,
        ])

        expect(process.listenerCount('SIGTERM')).toBe(before)
    })

    test('a Redis client error is logged with the name of the connection', () => {
        const client = new EventEmitter()
        logConnectionErrors('cache', client)
        const error = new Error('connect ECONNREFUSED 127.0.0.1:6379')

        expect(() => client.emit('error', error)).not.toThrow()
        expect(redisErrorLog).toHaveBeenCalledWith(
            { connection: 'cache', err: error },
            expect.stringContaining('ECONNREFUSED')
        )
    })
})
