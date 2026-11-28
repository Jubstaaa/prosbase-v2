import {
    afterEach,
    beforeEach,
    describe,
    expect,
    jest,
    mock,
    test,
} from 'bun:test'

import type { GameWatch, MonitorCommands } from './game-monitor.ts'

import { rejectCommand } from '../../test/reject-command.ts'
import {
    GAME_STATUS_INTERVAL_MS,
    GameMonitor,
    SCOREBOARD_TOGGLE_INTERVAL_MS,
    SPECTATOR_DELAY_MS,
} from './game-monitor.ts'

type StatusResult = () => Promise<{
    active: boolean
    gameLength: null | number
}>

async function advance(ms: number) {
    jest.advanceTimersByTime(ms)
    for (let i = 0; i < 20; i++) await Promise.resolve()
}

function setup() {
    const calls: { args?: Record<string, unknown>; command: string }[] = []
    let status: StatusResult = () =>
        Promise.resolve({ active: true, gameLength: 900 })
    let toggle: () => Promise<void> = async () => {}

    const commands: MonitorCommands = {
        checkGameStatus: game => {
            calls.push({ args: { ...game }, command: 'check_game_status' })
            return status()
        },
        toggleScoreboard: () => {
            calls.push({ command: 'toggle_scoreboard' })
            return toggle()
        },
    }

    const logs: string[] = []
    const watch: GameWatch = {
        game: { gameName: 'Caps', region: 'euw', tagLine: 'EUW' },
        log: message => void logs.push(message),
        onAuthExpired: mock(async () => {}),
        onSpectatorDelayOver: mock(() => {}),
        onStillLive: mock(() => {}),
    }

    return {
        calls,
        countOf: (command: string) =>
            calls.filter(call => call.command === command).length,
        logs,
        monitor: new GameMonitor(commands),
        setStatus: (next: StatusResult) => void (status = next),
        setToggle: (next: () => Promise<void>) => void (toggle = next),
        watch,
    }
}

beforeEach(() => {
    jest.useFakeTimers()
})

afterEach(() => {
    jest.useRealTimers()
})

describe('GameMonitor', () => {
    test('checks the watched game and reports it still live', async () => {
        const { calls, monitor, watch } = setup()
        monitor.start(watch)

        await advance(GAME_STATUS_INTERVAL_MS)

        expect(calls).toContainEqual({
            args: { gameName: 'Caps', region: 'euw', tagLine: 'EUW' },
            command: 'check_game_status',
        })
        expect(watch.onStillLive).toHaveBeenCalledTimes(1)
    })

    test('toggles the scoreboard and logs a failing toggle once per streak', async () => {
        const { countOf, logs, monitor, setToggle, watch } = setup()
        monitor.start(watch)
        setToggle(() => rejectCommand('League not focused'))

        await advance(SCOREBOARD_TOGGLE_INTERVAL_MS)
        await advance(SCOREBOARD_TOGGLE_INTERVAL_MS)

        expect(countOf('toggle_scoreboard')).toBe(2)
        expect(
            logs.filter(l => l.startsWith('Scoreboard toggle skipped'))
        ).toEqual(['Scoreboard toggle skipped: League not focused'])
    })

    test('an ended game stops the checks and hands over after the spectator delay', async () => {
        const { countOf, logs, monitor, setStatus, watch } = setup()
        monitor.start(watch)
        setStatus(() => Promise.resolve({ active: false, gameLength: null }))

        await advance(GAME_STATUS_INTERVAL_MS)
        expect(logs).toContain(
            'Game ended — waiting 3 minutes for spectator delay...'
        )
        const toggles = countOf('toggle_scoreboard')

        await advance(SPECTATOR_DELAY_MS - 1)
        expect(watch.onSpectatorDelayOver).not.toHaveBeenCalled()
        expect(countOf('check_game_status')).toBe(1)
        expect(countOf('toggle_scoreboard')).toBe(toggles)

        await advance(1)
        expect(logs.at(-1)).toBe(
            'Spectator delay over — scanning for new games...'
        )
        expect(watch.onSpectatorDelayOver).toHaveBeenCalledTimes(1)
    })

    test('a failing check keeps the watch going and is logged once per streak', async () => {
        const { countOf, logs, monitor, setStatus, watch } = setup()
        monitor.start(watch)
        setStatus(() =>
            rejectCommand({ kind: 'http', message: '502 Bad Gateway' })
        )

        await advance(GAME_STATUS_INTERVAL_MS)
        await advance(GAME_STATUS_INTERVAL_MS)

        expect(countOf('check_game_status')).toBe(2)
        expect(
            logs.filter(l => l.startsWith('Game status check failed'))
        ).toEqual([
            'Game status check failed, still spectating: 502 Bad Gateway',
        ])
        expect(watch.onSpectatorDelayOver).not.toHaveBeenCalled()
        expect(watch.onAuthExpired).not.toHaveBeenCalled()
    })

    test('a 401 hands over to the auth-expiry handler', async () => {
        const { logs, monitor, setStatus, watch } = setup()
        monitor.start(watch)
        setStatus(() =>
            rejectCommand({
                kind: 'unauthorized',
                message: 'Game status check failed: 401 Unauthorized',
            })
        )

        await advance(GAME_STATUS_INTERVAL_MS)

        expect(watch.onAuthExpired).toHaveBeenCalledTimes(1)
        expect(logs.some(l => l.startsWith('Game status check failed'))).toBe(
            false
        )
    })

    test('a check that answers after stop() is ignored', async () => {
        let answer!: (result: {
            active: boolean
            gameLength: null | number
        }) => void
        const { logs, monitor, setStatus, watch } = setup()
        monitor.start(watch)
        setStatus(() => new Promise(resolve => (answer = resolve)))

        await advance(GAME_STATUS_INTERVAL_MS)
        monitor.stop()
        answer({ active: false, gameLength: null })
        await advance(SPECTATOR_DELAY_MS)

        expect(logs).not.toContain(
            'Game ended — waiting 3 minutes for spectator delay...'
        )
        expect(watch.onSpectatorDelayOver).not.toHaveBeenCalled()
    })

    test('starting a new watch replaces the previous one', async () => {
        const { countOf, monitor, watch } = setup()
        const replacement = { ...watch, onStillLive: mock(() => {}) }
        monitor.start(watch)
        monitor.start(replacement)

        await advance(GAME_STATUS_INTERVAL_MS)

        expect(countOf('check_game_status')).toBe(1)
        expect(watch.onStillLive).not.toHaveBeenCalled()
        expect(replacement.onStillLive).toHaveBeenCalledTimes(1)
    })

    test('stop() clears every timer, including the spectator delay', async () => {
        const { calls, monitor, setStatus, watch } = setup()
        monitor.start(watch)
        setStatus(() => Promise.resolve({ active: false, gameLength: null }))
        await advance(GAME_STATUS_INTERVAL_MS)

        monitor.stop()
        const callsAtStop = calls.length
        await advance(SPECTATOR_DELAY_MS * 2)

        expect(calls).toHaveLength(callsAtStop)
        expect(watch.onSpectatorDelayOver).not.toHaveBeenCalled()
    })
})
