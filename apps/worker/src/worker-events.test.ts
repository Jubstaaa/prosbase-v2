import { afterEach, beforeEach, describe, expect, spyOn, test } from 'bun:test'
import { EventEmitter } from 'node:events'
import type { Worker } from 'bullmq'
import { logConnectionErrors, superviseWorkers } from './worker-events.ts'

describe('error listeners', () => {
    let errorLog: ReturnType<typeof spyOn>

    beforeEach(() => {
        errorLog = spyOn(console, 'error').mockImplementation(() => {})
    })

    afterEach(() => {
        errorLog.mockRestore()
    })

    // An EventEmitter with no 'error' listener throws when one is emitted, which is how
    // a dropped Redis connection could otherwise surface from inside a worker.
    test('a worker error is logged with the worker name instead of being thrown', () => {
        const worker = Object.assign(new EventEmitter(), { name: 'match-process' })
        superviseWorkers([worker as unknown as Worker])

        expect(() => worker.emit('error', new Error('Connection is closed.'))).not.toThrow()
        expect(errorLog.mock.calls[0]![0]).toBe('[match-process] worker error')
    })

    test('supervising workers registers no signal handler of its own', () => {
        const before = process.listenerCount('SIGTERM')
        superviseWorkers([Object.assign(new EventEmitter(), { name: 'stream-status' }) as unknown as Worker])

        expect(process.listenerCount('SIGTERM')).toBe(before)
    })

    test('a Redis client error is logged with the name of the connection', () => {
        const client = new EventEmitter()
        logConnectionErrors('cache', client)

        expect(() => client.emit('error', new Error('connect ECONNREFUSED 127.0.0.1:6379'))).not.toThrow()
        expect(errorLog).toHaveBeenCalledWith('[redis:cache] connection error:', 'connect ECONNREFUSED 127.0.0.1:6379')
    })
})
