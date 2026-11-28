import { GlobalRegistrator } from '@happy-dom/global-registrator'
import { afterAll, beforeEach, describe, expect, mock, test } from 'bun:test'

import type { Settings } from '../../tauri/commands.ts'

import { rejectCommand } from '../../test/reject-command.ts'

GlobalRegistrator.register()
afterAll(() => GlobalRegistrator.unregister())

type Args = Record<string, unknown>
type CommandHandler = (args: Args) => unknown

const SETTINGS: Settings = {
    twitch_channel: '#prosbase',
    twitch_client_id: 'client-id',
    twitch_oauth: 'oauth:twitch-secret',
}

let commands: Record<string, CommandHandler> = {}
const invokeCalls: { args: Args; command: string }[] = []

const invoke = mock((command: string, args: Args = {}) => {
    invokeCalls.push({ args, command })
    const handler = commands[command]
    if (!handler)
        return Promise.reject(new Error(`Unexpected command ${command}`))
    return new Promise(resolve => resolve(handler(args)))
})

await mock.module('@tauri-apps/api/core', () => ({ invoke }))

const { act, renderHook } = await import('@testing-library/react')
const { useAppConfig } = await import('./use-app-config.ts')

async function loaded() {
    const logs: string[] = []

    const addLog = (msg: string) => void logs.push(msg)
    const hook = renderHook(() => useAppConfig(addLog))
    await act(async () => {})
    return { hook, logs }
}

beforeEach(() => {
    invokeCalls.length = 0
    commands = {
        get_config: () => ({
            authenticated: false,
            settings: SETTINGS,
            warnings: [],
        }),
    }
})

describe('useAppConfig loading', () => {
    test('loads the settings and whether a login is kept, and logs the warnings', async () => {
        commands.get_config = () => ({
            authenticated: true,
            settings: SETTINGS,
            warnings: ['Could not read the Twitch OAuth token'],
        })

        const { hook, logs } = await loaded()

        expect(hook.result.current.settings).toEqual(SETTINGS)
        expect(hook.result.current.authenticated).toBe(true)
        expect(logs).toEqual(['Could not read the Twitch OAuth token'])
    })

    test('warnings from the load are kept as notices for the login screen', async () => {
        commands.get_config = () => ({
            authenticated: false,
            settings: SETTINGS,
            warnings: ['Could not read the admin token'],
        })

        const { hook } = await loaded()

        expect(hook.result.current.notices).toEqual([
            'Could not read the admin token',
        ])
    })

    test('a failed load has no settings to save over, only its reason, until it is retried', async () => {
        commands.get_config = () =>
            rejectCommand({
                kind: 'platform',
                message: 'config.json could not be read: locked',
            })

        const { hook, logs } = await loaded()

        expect(hook.result.current.settings).toBeNull()
        expect(hook.result.current.loadError).toBe(
            'config.json could not be read: locked'
        )
        expect(logs).toEqual([
            'Config load failed: config.json could not be read: locked',
        ])

        commands.get_config = () => ({
            authenticated: false,
            settings: SETTINGS,
            warnings: [],
        })
        await act(() => hook.result.current.retryLoad())

        expect(hook.result.current.loadError).toBeNull()
        expect(hook.result.current.settings).toEqual(SETTINGS)
    })

    test('a load result of the wrong shape fails the load and names the command', async () => {
        commands.get_config = () => ({
            authenticated: true,
            settings: { ...SETTINGS, auth_token: 'leaked' },
            warnings: [],
        })

        const { hook } = await loaded()

        expect(hook.result.current.settings).toBeNull()
        expect(hook.result.current.loadError).toStartWith(
            'get_config returned an unexpected shape'
        )
        expect(hook.result.current.loadError).not.toContain('leaked')
    })
})

describe('useAppConfig login', () => {
    test('a login counts once the command has kept the token, and its warnings are logged', async () => {
        commands.admin_login = () => [
            'Could not remove the Twitch OAuth token from the credential store',
        ]
        const { hook, logs } = await loaded()

        await act(() => hook.result.current.handleLogin('secret', '123456'))

        expect(invokeCalls.at(-1)).toEqual({
            args: { request: { code: '123456', password: 'secret' } },
            command: 'admin_login',
        })
        expect(hook.result.current.authenticated).toBe(true)
        expect(logs).toEqual([
            'Authenticated',
            'Could not remove the Twitch OAuth token from the credential store',
        ])
    })

    test('a blank code is sent as no code', async () => {
        commands.admin_login = () => []
        const { hook } = await loaded()

        await act(() => hook.result.current.handleLogin('secret', ''))

        expect(invokeCalls.at(-1)?.args).toEqual({
            request: { code: null, password: 'secret' },
        })
    })

    test('a login whose answer has the wrong shape checks the backend and counts if it kept the token', async () => {
        commands.admin_login = () => ({ token: 'should not be here' })
        const { hook, logs } = await loaded()
        commands.get_config = () => ({
            authenticated: true,
            settings: SETTINGS,
            warnings: [],
        })

        await act(() => hook.result.current.handleLogin('secret', ''))

        expect(hook.result.current.authenticated).toBe(true)
        expect(logs[0]).toStartWith(
            'Authenticated, but the login answer was unexpected: admin_login returned an unexpected shape'
        )
    })

    test('a login whose answer has the wrong shape still fails when the backend did not keep the token', async () => {
        commands.admin_login = () => 'nonsense'
        const { hook } = await loaded()

        let thrown: unknown
        await act(() =>
            hook.result.current
                .handleLogin('secret', '')
                .catch((err: unknown) => void (thrown = err))
        )

        expect((thrown as Error).message).toStartWith(
            'admin_login returned an unexpected shape'
        )
        expect(hook.result.current.authenticated).toBe(false)
    })

    test('a successful login clears the notices', async () => {
        commands.get_config = () => ({
            authenticated: false,
            settings: SETTINGS,
            warnings: ['Could not read the admin token'],
        })
        commands.admin_login = () => []
        const { hook } = await loaded()

        await act(() => hook.result.current.handleLogin('secret', ''))

        expect(hook.result.current.notices).toEqual([])
    })

    test('a login that could not be kept stays logged out and throws the reason for the form', async () => {
        commands.admin_login = () =>
            rejectCommand({
                kind: 'platform',
                message:
                    'Could not save the admin token in the credential store: denied',
            })
        const { hook, logs } = await loaded()

        let thrown: unknown
        await act(() =>
            hook.result.current
                .handleLogin('secret', '')
                .catch((err: unknown) => void (thrown = err))
        )

        expect(thrown).toBeInstanceOf(Error)
        expect((thrown as Error).message).toBe(
            'Could not save the admin token in the credential store: denied'
        )
        expect(hook.result.current.authenticated).toBe(false)
        expect(logs).toEqual([])
    })
})

describe('useAppConfig logout', () => {
    test('logs out at once and asks the backend to forget the token, keeping its warnings as notices', async () => {
        commands.get_config = () => ({
            authenticated: true,
            settings: SETTINGS,
            warnings: [],
        })
        commands.logout = () => [
            'Could not remove the Twitch OAuth token from the credential store: denied',
        ]
        const { hook, logs } = await loaded()

        await act(() => hook.result.current.logout())

        expect(hook.result.current.authenticated).toBe(false)
        expect(invokeCalls.at(-1)).toEqual({ args: {}, command: 'logout' })
        expect(logs).toEqual([
            'Could not remove the Twitch OAuth token from the credential store: denied',
        ])
        expect(hook.result.current.notices).toEqual([
            'Could not remove the Twitch OAuth token from the credential store: denied',
        ])
    })

    test('a logout the backend could not save is logged', async () => {
        commands.get_config = () => ({
            authenticated: true,
            settings: SETTINGS,
            warnings: [],
        })
        commands.logout = () =>
            rejectCommand({
                kind: 'platform',
                message: 'config.json: disk full',
            })
        const { hook, logs } = await loaded()

        await act(() => hook.result.current.logout())

        expect(hook.result.current.authenticated).toBe(false)
        expect(logs).toEqual(['Logout failed: config.json: disk full'])
        expect(hook.result.current.notices).toEqual([
            'Logout failed: config.json: disk full',
        ])
    })
})
