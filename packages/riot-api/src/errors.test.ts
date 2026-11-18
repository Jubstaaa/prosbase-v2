import { describe, expect, test } from 'bun:test'
import { isRiotNotFound, riotErrorStatus } from './errors.ts'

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
