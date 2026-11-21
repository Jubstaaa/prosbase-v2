import { afterAll, afterEach, describe, expect, mock, test } from 'bun:test'
import { GlobalRegistrator } from '@happy-dom/global-registrator'

import { rejectCommand } from './test/reject-command.ts'

import type { Settings } from './tauri/commands.ts'

// Testing Library reads the DOM globals when it loads, so they must exist before it is imported.
GlobalRegistrator.register()
afterAll(() => GlobalRegistrator.unregister())

type Args = Record<string, unknown>

const SETTINGS: Settings = {
    twitch_channel: '#prosbase',
    twitch_oauth: 'oauth:twitch-secret',
    twitch_client_id: 'client-id',
}

let authenticated = true
let getConfig: () => unknown = () => ({ settings: SETTINGS, authenticated, warnings: [] })
let saveConfig: (args: Args) => unknown = () => []
let adminLogin: (args: Args) => unknown = () => []

const invoke = mock((command: string, args: Args = {}) => {
    if (command === 'get_config') return Promise.resolve().then(getConfig)
    if (command === 'save_config') return Promise.resolve(saveConfig(args))
    if (command === 'admin_login') return Promise.resolve(adminLogin(args))
    return Promise.reject(new Error(`Unexpected command ${command}`))
})

await mock.module('@tauri-apps/api/core', () => ({ invoke }))
await mock.module('@tauri-apps/api/event', () => ({ listen: () => Promise.resolve(() => {}) }))
await mock.module('@tauri-apps/plugin-updater', () => ({ check: () => Promise.resolve(null) }))
await mock.module('@tauri-apps/plugin-process', () => ({ relaunch: async () => {} }))

const { act, cleanup, fireEvent, render, screen } = await import('@testing-library/react')
const { App } = await import('./app.tsx')

afterEach(() => {
    cleanup()
    authenticated = true
    getConfig = () => ({ settings: SETTINGS, authenticated, warnings: [] })
    saveConfig = () => []
    adminLogin = () => []
})

async function openSettings() {
    render(<App />)
    await act(async () => {})
    fireEvent.click(screen.getByRole('button', { name: 'Settings' }))
}

function channelInput() {
    return screen.getByPlaceholderText<HTMLInputElement>('jubstaaa')
}

// The activity log prefixes every entry with its time.
function logEntry(message: string) {
    return screen.getByText((text) => text.endsWith(`] ${message}`))
}

async function saveChannel(channel: string) {
    fireEvent.change(channelInput(), { target: { value: channel } })
    await act(() => {
        fireEvent.click(screen.getByRole('button', { name: 'Save Settings' }))
        return Promise.resolve()
    })
}

describe('saving settings', () => {
    test('a failed save keeps what was typed, shows why and logs it', async () => {
        saveConfig = () => rejectCommand({ kind: 'platform', message: 'config.json: Access is denied.' })
        await openSettings()

        await saveChannel('#newchannel')

        expect(screen.getByRole('alert').textContent).toBe('config.json: Access is denied.')
        expect(channelInput().value).toBe('#newchannel')

        fireEvent.click(screen.getByRole('button', { name: 'Dashboard' }))
        expect(logEntry('Config save failed: config.json: Access is denied.')).toBeTruthy()
    })

    test('a successful save returns to the dashboard and logs its warnings', async () => {
        saveConfig = () => ['Could not save the admin token in the credential store']
        await openSettings()

        await saveChannel('#newchannel')

        expect(invoke).toHaveBeenCalledWith('save_config', { settings: { ...SETTINGS, twitch_channel: '#newchannel' } })
        expect(screen.queryByRole('button', { name: 'Save Settings' })).toBeNull()
        expect(logEntry('Config saved')).toBeTruthy()
        expect(logEntry('Could not save the admin token in the credential store')).toBeTruthy()
    })
})

describe('logging in', () => {
    async function logIn() {
        authenticated = false
        render(<App />)
        await act(async () => {})
        fireEvent.change(screen.getByLabelText('Admin Password'), { target: { value: 'secret' } })
        await act(() => {
            fireEvent.click(screen.getByRole('button', { name: 'Login' }))
            return Promise.resolve()
        })
    }

    test('a login the backend kept opens the dashboard and logs it', async () => {
        await logIn()

        expect(invoke).toHaveBeenCalledWith('admin_login', { request: { password: 'secret', code: null } })
        expect(screen.queryByLabelText('Admin Password')).toBeNull()
        expect(logEntry('Authenticated')).toBeTruthy()
    })

    test('a login the backend could not keep stays on the form and says why', async () => {
        adminLogin = () => rejectCommand({ kind: 'platform', message: 'Could not save the admin token in the credential store: denied' })

        await logIn()

        expect(screen.getByRole('alert').textContent).toBe('Could not save the admin token in the credential store: denied')
        expect(screen.getByLabelText<HTMLInputElement>('Admin Password').value).toBe('secret')
    })
})

describe('loading the settings', () => {
    test('a failed load blocks the app with its reason until a retry succeeds', async () => {
        getConfig = () => rejectCommand({ kind: 'platform', message: 'config.json could not be read: locked' })
        render(<App />)
        await act(async () => {})

        expect(screen.getByRole('alert').textContent).toContain('config.json could not be read: locked')
        expect(screen.queryByLabelText('Admin Password')).toBeNull()

        authenticated = false
        getConfig = () => ({ settings: SETTINGS, authenticated, warnings: ['Could not read the admin token'] })
        await act(() => {
            fireEvent.click(screen.getByRole('button', { name: 'Retry' }))
            return Promise.resolve()
        })

        expect(screen.getByLabelText('Admin Password')).toBeTruthy()
        expect(screen.getByRole('alert').textContent).toContain('Could not read the admin token')
    })
})
