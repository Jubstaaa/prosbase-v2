import { EventEmitter } from 'node:events'
import { afterEach, describe, expect, test, vi } from 'vitest'

import { createLogger } from './logger.ts'
import { logOutages } from './redis-outages.ts'

const log = createLogger('redis')

describe('logOutages', () => {
    const spies: { mockRestore(): void }[] = []
    afterEach(() => spies.splice(0).forEach(spy => spy.mockRestore()))

    test('an error event does not throw for lack of a listener', () => {
        spies.push(vi.spyOn(log, 'error').mockImplementation(() => {}))
        const client = new EventEmitter()
        logOutages('data', client)

        expect(() =>
            client.emit('error', new Error('connect ECONNREFUSED'))
        ).not.toThrow()
    })

    test('logs one line per outage and one when the connection is back', () => {
        const errors = vi.spyOn(log, 'error').mockImplementation(() => {})
        const infos = vi.spyOn(log, 'info').mockImplementation(() => {})
        spies.push(errors, infos)
        const client = new EventEmitter()
        logOutages('response-cache', client)

        client.emit('error', new Error('connect ECONNREFUSED'))
        client.emit('error', new Error('connect ECONNREFUSED'))
        client.emit('error', new Error('connect ECONNREFUSED'))
        client.emit('ready')
        client.emit('error', new Error('Connection is closed.'))

        expect(errors).toHaveBeenCalledTimes(2)
        expect(infos).toHaveBeenCalledTimes(1)
        expect(String(infos.mock.calls[0]![1])).toContain(
            'response-cache restored'
        )
    })

    test('a ready event without an outage logs nothing', () => {
        const infos = vi.spyOn(log, 'info').mockImplementation(() => {})
        spies.push(infos)
        const client = new EventEmitter()
        logOutages('rate-limit', client)

        client.emit('ready')

        expect(infos).not.toHaveBeenCalled()
    })
})
