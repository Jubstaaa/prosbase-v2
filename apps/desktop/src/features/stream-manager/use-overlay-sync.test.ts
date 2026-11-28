import { GlobalRegistrator } from '@happy-dom/global-registrator'
import { afterAll, beforeEach, describe, expect, mock, test } from 'bun:test'

import type { CommandError, DesktopOverlayState } from '../../tauri/commands.ts'

import { rejectCommand } from '../../test/reject-command.ts'

GlobalRegistrator.register()
afterAll(() => GlobalRegistrator.unregister())

type Args = Record<string, unknown>

let setOverlayState: (args: Args) => Promise<void> = async () => {}
const overlayCalls: Args[] = []

const invoke = mock(async (command: string, args: Args = {}) => {
    if (command !== 'set_overlay_state')
        throw new Error(`Unexpected command ${command}`)
    overlayCalls.push(args)
    return setOverlayState(args)
})

await mock.module('@tauri-apps/api/core', () => ({ invoke }))

const { act, renderHook } = await import('@testing-library/react')
const { useOverlaySync } = await import('./use-overlay-sync.ts')

const SPECTATING: DesktopOverlayState = {
    gameName: 'Caps',
    mode: 'spectating',
    region: 'euw',
    tagLine: 'EUW',
}

const unauthorized: CommandError = {
    kind: 'unauthorized',
    message: 'Overlay state update failed: 401 Unauthorized',
}
const badGateway: CommandError = {
    kind: 'http',
    message: 'Overlay state update failed: 502 Bad Gateway',
}

async function flush() {
    for (let i = 0; i < 20; i++) await Promise.resolve()
}

function setup(authenticated = true) {
    const logs: string[] = []
    const addLog = (msg: string) => void logs.push(msg)
    const onAuthExpired = mock(async () => {})
    const hook = renderHook(
        (props: { authenticated: boolean }) =>
            useOverlaySync(props.authenticated, addLog, onAuthExpired),
        {
            initialProps: { authenticated },
        }
    )
    const push = (data: DesktopOverlayState) =>
        act(async () => {
            hook.result.current(data)
            await flush()
        })
    const setAuthenticated = (value: boolean) =>
        hook.rerender({ authenticated: value })
    return { logs, onAuthExpired, push, setAuthenticated }
}

beforeEach(() => {
    overlayCalls.length = 0
    setOverlayState = async () => {}
})

describe('useOverlaySync', () => {
    test('pushes the overlay state', async () => {
        const { logs, onAuthExpired, push } = setup()

        await push({ mode: 'idle' })

        expect(overlayCalls).toEqual([{ state: { mode: 'idle' } }])
        expect(logs).toEqual([])
        expect(onAuthExpired).not.toHaveBeenCalled()
    })

    test('nothing is pushed while logged out', async () => {
        const { push } = setup(false)

        await push({ mode: 'idle' })

        expect(overlayCalls).toEqual([])
    })

    test('a rejected session logs out once and pushes nothing more until the next login', async () => {
        setOverlayState = () => rejectCommand(unauthorized)
        const { logs, onAuthExpired, push, setAuthenticated } = setup()

        await push(SPECTATING)
        await push({ mode: 'idle' })

        expect(onAuthExpired).toHaveBeenCalledTimes(1)
        expect(overlayCalls).toHaveLength(1)
        expect(logs).toEqual([])

        setAuthenticated(false)
        setAuthenticated(true)
        setOverlayState = async () => {}
        await push({ mode: 'idle' })
        expect(overlayCalls).toHaveLength(2)
    })

    test('other failures are logged once per streak and do not log out', async () => {
        setOverlayState = () => rejectCommand(badGateway)
        const { logs, onAuthExpired, push } = setup()

        await push(SPECTATING)
        await push(SPECTATING)

        expect(logs).toEqual([
            'Overlay update failed: Overlay state update failed: 502 Bad Gateway',
        ])
        expect(onAuthExpired).not.toHaveBeenCalled()
    })
})
