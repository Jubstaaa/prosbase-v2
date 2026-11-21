import { afterAll, beforeEach, describe, expect, mock, test } from 'bun:test'
import { GlobalRegistrator } from '@happy-dom/global-registrator'

import { rejectCommand } from '../../test/reject-command.ts'

import type { AppConfig, CommandError } from '../../tauri/commands.ts'

// Testing Library reads the DOM globals when it loads, so they must exist before it is imported.
// Every test file shares one process under `bun test`, so they are removed again at the end.
GlobalRegistrator.register()
afterAll(() => GlobalRegistrator.unregister())

type Args = Record<string, unknown>

let setOverlayState: (args: Args) => Promise<void> = async () => {}
const overlayCalls: Args[] = []

const invoke = mock(async (command: string, args: Args = {}) => {
    if (command !== 'set_overlay_state') throw new Error(`Unexpected command ${command}`)
    overlayCalls.push(args)
    return setOverlayState(args)
})

await mock.module('@tauri-apps/api/core', () => ({ invoke }))

const { act, renderHook } = await import('@testing-library/react')
const { useOverlaySync } = await import('./use-overlay-sync.ts')

const CONFIG: AppConfig = { twitch_channel: '#prosbase', twitch_oauth: '', twitch_client_id: '', auth_token: 'api-token' }

const unauthorized: CommandError = { kind: 'unauthorized', message: 'Overlay state update failed: 401 Unauthorized' }
const badGateway: CommandError = { kind: 'http', message: 'Overlay state update failed: 502 Bad Gateway' }

async function flush() {
    for (let i = 0; i < 20; i++) await Promise.resolve()
}

function setup(token = 'api-token') {
    const logs: string[] = []
    const addLog = (msg: string) => void logs.push(msg)
    const onAuthExpired = mock(async () => {})
    const hook = renderHook(() => useOverlaySync(CONFIG, token, addLog, onAuthExpired))
    const push = (data: Args) =>
        act(async () => {
            hook.result.current(data)
            await flush()
        })
    return { logs, onAuthExpired, push }
}

beforeEach(() => {
    overlayCalls.length = 0
    setOverlayState = async () => {}
})

describe('useOverlaySync', () => {
    test('pushes the overlay state with the API token', async () => {
        const { push, logs, onAuthExpired } = setup()

        await push({ mode: 'idle' })

        expect(overlayCalls).toEqual([{ token: 'api-token', state: { mode: 'idle' } }])
        expect(logs).toEqual([])
        expect(onAuthExpired).not.toHaveBeenCalled()
    })

    test('a rejected token logs out once and is not sent again', async () => {
        setOverlayState = () => rejectCommand(unauthorized)
        const { push, logs, onAuthExpired } = setup()

        await push({ mode: 'poll' })
        await push({ mode: 'idle' })

        expect(onAuthExpired).toHaveBeenCalledTimes(1)
        expect(overlayCalls).toHaveLength(1)
        expect(logs).toEqual([])
    })

    test('other failures are logged once per streak and do not log out', async () => {
        setOverlayState = () => rejectCommand(badGateway)
        const { push, logs, onAuthExpired } = setup()

        await push({ mode: 'poll' })
        await push({ mode: 'poll' })

        expect(logs).toEqual(['Overlay update failed: Overlay state update failed: 502 Bad Gateway'])
        expect(onAuthExpired).not.toHaveBeenCalled()
    })
})
