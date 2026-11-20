import { describe, expect, test } from 'bun:test'

import { errorMessage, isAuthError, isCommandError } from './tauri.ts'

describe('isCommandError', () => {
    test('accepts the tagged errors the commands reject with', () => {
        expect(isCommandError({ kind: 'unauthorized', message: 'Title update failed: 401' })).toBe(true)
        expect(isCommandError({ kind: 'platform', message: 'Unsupported OS' })).toBe(true)
    })

    test('rejects anything else', () => {
        expect(isCommandError('API error: 401')).toBe(false)
        expect(isCommandError(new Error('boom'))).toBe(false)
        expect(isCommandError(null)).toBe(false)
        expect(isCommandError(undefined)).toBe(false)
        expect(isCommandError({ kind: 'teapot', message: 'no' })).toBe(false)
        expect(isCommandError({ kind: 'network' })).toBe(false)
        expect(isCommandError({ kind: 'network', message: 42 })).toBe(false)
    })
})

describe('errorMessage', () => {
    test('shows the message of every shape a failure arrives in', () => {
        expect(errorMessage({ kind: 'invalid', message: 'Unsupported platform: pbe1' })).toBe('Unsupported platform: pbe1')
        expect(errorMessage('API error: 502')).toBe('API error: 502')
        expect(errorMessage(new Error('Twitch refused'))).toBe('Twitch refused')
        expect(errorMessage(undefined)).toBe('undefined')
    })
})

describe('isAuthError', () => {
    test('logs out on a tagged unauthorized error and on nothing else tagged', () => {
        expect(isAuthError({ kind: 'unauthorized', message: 'Session expired' })).toBe(true)
        expect(isAuthError({ kind: 'http', message: 'API error: 401' })).toBe(false)
        expect(isAuthError({ kind: 'network', message: 'Unauthorized proxy' })).toBe(false)
    })

    test('recognises the 401 messages the api.rs commands still reject with', () => {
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
