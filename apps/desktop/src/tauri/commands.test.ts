import { describe, expect, mock, test } from 'bun:test'

let invokeResult: unknown = null
await mock.module('@tauri-apps/api/core', () => ({
    invoke: () => Promise.resolve(invokeResult),
}))

await mock.module('@tauri-apps/api/event', () => ({
    listen: () => Promise.resolve(() => {}),
}))

const { commands, errorMessage, isAuthError, isCommandError } =
    await import('./commands.ts')

describe('isCommandError', () => {
    test('accepts the tagged errors the commands reject with', () => {
        expect(
            isCommandError({
                kind: 'unauthorized',
                message: 'Title update failed: 401',
            })
        ).toBe(true)
        expect(
            isCommandError({ kind: 'platform', message: 'Unsupported OS' })
        ).toBe(true)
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

describe('command results', () => {
    test('a result of the wrong shape is an error that names the command and what was wrong', async () => {
        invokeResult = { active: 'yes', gameLength: null }

        const error = await commands
            .checkGameStatus({
                gameName: 'Caps',
                region: 'euw',
                tagLine: 'EUW',
            })
            .catch((err: unknown) => err)

        expect(error).toBeInstanceOf(Error)
        expect((error as Error).message).toStartWith(
            'check_game_status returned an unexpected shape:'
        )
        expect((error as Error).message).toContain('active')
        expect((error as Error).message).not.toContain('{')
    })
})

describe('errorMessage', () => {
    test('shows the message of every shape a failure arrives in', () => {
        expect(
            errorMessage({
                kind: 'invalid',
                message: 'Unsupported platform: pbe1',
            })
        ).toBe('Unsupported platform: pbe1')
        expect(errorMessage(new Error('Twitch refused'))).toBe('Twitch refused')
        expect(errorMessage(undefined)).toBe('undefined')
    })
})

describe('isAuthError', () => {
    test('logs out on a tagged unauthorized error and on nothing else tagged', () => {
        expect(
            isAuthError({ kind: 'unauthorized', message: 'Session expired' })
        ).toBe(true)
        expect(isAuthError({ kind: 'http', message: 'API error: 401' })).toBe(
            false
        )
        expect(
            isAuthError({ kind: 'network', message: 'Unauthorized proxy' })
        ).toBe(false)
    })

    test('never reads a logout out of an untagged failure, whatever its message says', () => {
        expect(isAuthError('API error: 401')).toBe(false)
        expect(
            isAuthError(
                new Error('Overlay state update failed: 401 Unauthorized')
            )
        ).toBe(false)
        expect(isAuthError(undefined)).toBe(false)
    })
})
