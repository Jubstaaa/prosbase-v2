import { afterAll, afterEach, describe, expect, mock, test } from 'bun:test'
import { GlobalRegistrator } from '@happy-dom/global-registrator'

import { rejectCommand } from './test/reject-command.ts'

import type { AppConfig } from './tauri/commands.ts'

// Testing Library reads the DOM globals when it loads, so they must exist before it is imported.
GlobalRegistrator.register()
afterAll(() => GlobalRegistrator.unregister())

type Args = Record<string, unknown>

const CONFIG: AppConfig = {
    twitch_channel: '#prosbase',
    twitch_oauth: 'oauth:twitch-secret',
    twitch_client_id: 'client-id',
    auth_token: 'api-token',
}

let saveConfig: (args: Args) => unknown = () => []

const invoke = mock((command: string, args: Args = {}) => {
    if (command === 'get_config') return Promise.resolve({ config: CONFIG, warnings: [] })
    if (command === 'save_config') return Promise.resolve(saveConfig(args))
    return Promise.reject(new Error(`Unexpected command ${command}`))
})

await mock.module('@tauri-apps/api/core', () => ({ invoke }))
await mock.module('@tauri-apps/plugin-updater', () => ({ check: () => Promise.resolve(null) }))
await mock.module('@tauri-apps/plugin-process', () => ({ relaunch: async () => {} }))

const { act, cleanup, fireEvent, render, screen } = await import('@testing-library/react')
const { App } = await import('./app.tsx')

afterEach(() => {
    cleanup()
    saveConfig = () => []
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

        expect(invoke).toHaveBeenCalledWith('save_config', { config: { ...CONFIG, twitch_channel: '#newchannel' } })
        expect(screen.queryByRole('button', { name: 'Save Settings' })).toBeNull()
        expect(logEntry('Config saved')).toBeTruthy()
        expect(logEntry('Could not save the admin token in the credential store')).toBeTruthy()
    })
})
