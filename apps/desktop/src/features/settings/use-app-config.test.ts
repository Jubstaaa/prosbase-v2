import { afterAll, beforeEach, describe, expect, mock, test } from 'bun:test'
import { GlobalRegistrator } from '@happy-dom/global-registrator'

import { rejectCommand } from '../../test/reject-command.ts'

import type { Settings } from '../../tauri/commands.ts'

// Testing Library reads the DOM globals when it loads, so they must exist before it is imported.
// Every test file shares one process under `bun test`, so they are removed again at the end.
GlobalRegistrator.register()
afterAll(() => GlobalRegistrator.unregister())

type Args = Record<string, unknown>
type CommandHandler = (args: Args) => unknown

const SETTINGS: Settings = { twitch_channel: '#prosbase', twitch_oauth: 'oauth:twitch-secret', twitch_client_id: 'client-id' }

let commands: Record<string, CommandHandler> = {}
const invokeCalls: Array<{ command: string; args: Args }> = []

const invoke = mock((command: string, args: Args = {}) => {
    invokeCalls.push({ command, args })
    const handler = commands[command]
    if (!handler) return Promise.reject(new Error(`Unexpected command ${command}`))
    return new Promise((resolve) => resolve(handler(args)))
})

await mock.module('@tauri-apps/api/core', () => ({ invoke }))

const { act, renderHook } = await import('@testing-library/react')
const { useAppConfig } = await import('./use-app-config.ts')

async function loaded() {
    const logs: string[] = []
    // Stable, as useActivityLog's is: a new function would load the config again.
    const addLog = (msg: string) => void logs.push(msg)
    const hook = renderHook(() => useAppConfig(addLog))
    await act(async () => {})
    return { hook, logs }
}

beforeEach(() => {
    invokeCalls.length = 0
    commands = {
        get_config: () => ({ settings: SETTINGS, authenticated: false, warnings: [] }),
    }
})

describe('useAppConfig loading', () => {
    test('loads the settings and whether a login is kept, and logs the warnings', async () => {
        commands.get_config = () => ({ settings: SETTINGS, authenticated: true, warnings: ['Could not read the Twitch OAuth token'] })

        const { hook, logs } = await loaded()

        expect(hook.result.current.settings).toEqual(SETTINGS)
        expect(hook.result.current.authenticated).toBe(true)
        expect(logs).toEqual(['Could not read the Twitch OAuth token'])
    })

    test('a failed load is logged and starts with empty settings, logged out', async () => {
        commands.get_config = () => rejectCommand({ kind: 'platform', message: 'No app data directory' })

        const { hook, logs } = await loaded()

        expect(hook.result.current.settings).toEqual({ twitch_channel: '', twitch_oauth: '', twitch_client_id: '' })
        expect(hook.result.current.authenticated).toBe(false)
        expect(logs).toEqual(['Config load failed: No app data directory'])
    })
})

describe('useAppConfig login', () => {
    test('a login counts once the command has kept the token, and its warnings are logged', async () => {
        commands.admin_login = () => ['Could not remove the Twitch OAuth token from the credential store']
        const { hook, logs } = await loaded()

        await act(() => hook.result.current.handleLogin('secret', '123456'))

        expect(invokeCalls.at(-1)).toEqual({ command: 'admin_login', args: { password: 'secret', code: '123456' } })
        expect(hook.result.current.authenticated).toBe(true)
        expect(logs).toEqual(['Authenticated', 'Could not remove the Twitch OAuth token from the credential store'])
    })

    test('a blank code is sent as no code', async () => {
        commands.admin_login = () => []
        const { hook } = await loaded()

        await act(() => hook.result.current.handleLogin('secret', ''))

        expect(invokeCalls.at(-1)?.args).toEqual({ password: 'secret', code: null })
    })

    test('a login that could not be kept stays logged out and throws the reason for the form', async () => {
        commands.admin_login = () =>
            rejectCommand({ kind: 'platform', message: 'Could not save the admin token in the credential store: denied' })
        const { hook, logs } = await loaded()

        let thrown: unknown
        await act(() => hook.result.current.handleLogin('secret', '').catch((err: unknown) => void (thrown = err)))

        expect(thrown).toBeInstanceOf(Error)
        expect((thrown as Error).message).toBe('Could not save the admin token in the credential store: denied')
        expect(hook.result.current.authenticated).toBe(false)
        expect(logs).toEqual([])
    })
})

describe('useAppConfig logout', () => {
    test('logs out at once and asks the backend to forget the token', async () => {
        commands.get_config = () => ({ settings: SETTINGS, authenticated: true, warnings: [] })
        commands.logout = () => []
        const { hook } = await loaded()

        await act(() => hook.result.current.logout())

        expect(hook.result.current.authenticated).toBe(false)
        expect(invokeCalls.at(-1)).toEqual({ command: 'logout', args: {} })
    })

    test('a logout the backend could not save is logged', async () => {
        commands.get_config = () => ({ settings: SETTINGS, authenticated: true, warnings: [] })
        commands.logout = () => rejectCommand({ kind: 'platform', message: 'config.json: disk full' })
        const { hook, logs } = await loaded()

        await act(() => hook.result.current.logout())

        expect(hook.result.current.authenticated).toBe(false)
        expect(logs).toEqual(['Logout failed: config.json: disk full'])
    })
})
