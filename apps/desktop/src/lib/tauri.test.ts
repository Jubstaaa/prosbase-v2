import { describe, expect, test } from 'bun:test'

import { isAuthError } from './tauri.ts'

describe('isAuthError', () => {
    test('recognises the 401 messages the commands reject with', () => {
        expect(isAuthError('API error: 401')).toBe(true)
        expect(isAuthError('Game status check failed: 401 Unauthorized')).toBe(true)
        expect(isAuthError(new Error('Overlay state update failed: 401 Unauthorized'))).toBe(true)
    })

    test('does not treat other failures as a logout', () => {
        expect(isAuthError('API error: 502')).toBe(false)
        expect(isAuthError('Game status check failed: 502 Bad Gateway')).toBe(false)
        expect(isAuthError('error sending request for url')).toBe(false)
        expect(isAuthError(undefined)).toBe(false)
    })
})
