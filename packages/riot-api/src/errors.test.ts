import { describe, expect, test } from 'bun:test'
import { TimeoutError } from 'es-toolkit'
import { isRiotNotFound, isRiotUnavailable, riotErrorStatus } from './errors.ts'

function riotError(status: number, message = 'Request failed') {
    return Object.assign(new Error(message), { status })
}

describe('riotErrorStatus', () => {
    test('reads the status twisted puts on its errors', () => {
        expect(riotErrorStatus(riotError(403))).toBe(403)
        expect(riotErrorStatus(riotError(429, 'Rate limit error'))).toBe(429)
    })

    test('has no status for plain errors and non-errors', () => {
        expect(riotErrorStatus(new Error('API timeout after 15000ms'))).toBeNull()
        expect(riotErrorStatus('404')).toBeNull()
        expect(riotErrorStatus(null)).toBeNull()
        expect(riotErrorStatus({ status: '404' })).toBeNull()
    })
})

describe('isRiotNotFound', () => {
    test('is true only for a 404 status', () => {
        expect(isRiotNotFound(riotError(404))).toBe(true)
        expect(isRiotNotFound(riotError(400))).toBe(false)
        expect(isRiotNotFound(riotError(403))).toBe(false)
        expect(isRiotNotFound(riotError(429))).toBe(false)
        expect(isRiotNotFound(riotError(503))).toBe(false)
    })

    // Regression: the old check was message.includes('404'), which matched any message
    // that happened to contain those digits and missed nothing about the real status.
    test('goes by status, not by digits in the message', () => {
        expect(isRiotNotFound(riotError(500, 'Request failed with status code 500 for match 4041'))).toBe(false)
        expect(isRiotNotFound(new Error('Request failed with status code 404'))).toBe(false)
    })
})

// Riot failing to answer is an outage on Riot's side, not a fault in the caller.
describe('isRiotUnavailable', () => {
    test('is true for our own timeout, an aborted request and a Riot server error', async () => {
        expect(isRiotUnavailable(new TimeoutError())).toBe(true)
        const signal = AbortSignal.timeout(1)
        await new Promise((resolve) => setTimeout(resolve, 10))
        expect(isRiotUnavailable(signal.reason)).toBe(true)
        expect(isRiotUnavailable(new DOMException('The operation was aborted.', 'AbortError'))).toBe(true)
        expect(isRiotUnavailable(riotError(500))).toBe(true)
        expect(isRiotUnavailable(riotError(503))).toBe(true)
    })

    test('is false for answers about the request and for other failures', () => {
        expect(isRiotUnavailable(riotError(404))).toBe(false)
        expect(isRiotUnavailable(riotError(403))).toBe(false)
        expect(isRiotUnavailable(riotError(429))).toBe(false)
        expect(isRiotUnavailable(new Error('connection refused'))).toBe(false)
        expect(isRiotUnavailable(null)).toBe(false)
    })
})
