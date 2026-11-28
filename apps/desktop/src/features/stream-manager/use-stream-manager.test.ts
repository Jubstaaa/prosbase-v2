import { GlobalRegistrator } from '@happy-dom/global-registrator'
import {
    afterAll,
    afterEach,
    beforeEach,
    describe,
    expect,
    jest,
    mock,
    test,
} from 'bun:test'

import type {
    ActiveGame,
    CommandError,
    DesktopOverlayState,
    LiveGame,
    Settings,
} from '../../tauri/commands.ts'
import type { AutoUpdater } from '../updater/updater.ts'
import type { SyncOverlay } from './use-overlay-sync.ts'

import { rejectCommand } from '../../test/reject-command.ts'

GlobalRegistrator.register()
afterAll(() => GlobalRegistrator.unregister())

type Args = Record<string, unknown>
type CommandHandler = (args: Args) => unknown

let commands: Record<string, CommandHandler> = {}
const invokeCalls: { args: Args; command: string }[] = []

const invoke = mock((command: string, sent: Args = {}) => {
    const args = (sent.request ?? sent) as Args
    invokeCalls.push({ args, command })
    const handler = commands[command]
    if (!handler)
        return Promise.reject(new Error(`Unexpected command ${command}`))

    return new Promise(resolve => resolve(handler(args)))
})

await mock.module('@tauri-apps/api/core', () => ({ invoke }))

const eventListeners = new Map<
    string,
    Set<(event: { payload: unknown }) => void>
>()
const listen = mock(
    (name: string, handler: (event: { payload: unknown }) => void) => {
        const handlers = eventListeners.get(name) ?? new Set()
        handlers.add(handler)
        eventListeners.set(name, handlers)
        return Promise.resolve(() => void handlers.delete(handler))
    }
)
await mock.module('@tauri-apps/api/event', () => ({ listen }))

type Listener = (...args: never[]) => void

class FakeChatClient {
    static instances: FakeChatClient[] = []
    static loginFails = false

    readonly channels: string[]
    quitCalls = 0
    sent: string[] = []
    private listeners = new Map<string, Set<Listener>>()

    constructor(options: { channels: string[] }) {
        this.channels = options.channels
        FakeChatClient.instances.push(this)
    }

    connect() {
        queueMicrotask(() => {
            if (FakeChatClient.loginFails)
                this.emit('authFailure', 'Login authentication failed', 0)
            else this.emit('authSuccess')
        })
    }

    emit(event: string, ...args: unknown[]) {
        for (const listener of (this.listeners.get(event) ?? new Set())
            .values()
            .toArray())
            (listener as (...a: unknown[]) => void)(...args)
    }

    onAuthenticationFailure = (listener: Listener) =>
        this.on('authFailure', listener)
    onAuthenticationSuccess = (listener: Listener) =>
        this.on('authSuccess', listener)
    onConnect = (listener: Listener) => this.on('connect', listener)
    onDisconnect = (listener: Listener) => this.on('disconnect', listener)
    onMessage = (listener: Listener) => this.on('message', listener)
    onTokenFetchFailure = (listener: Listener) =>
        this.on('tokenFailure', listener)

    quit() {
        this.quitCalls += 1
    }

    say(_channel: string, text: string) {
        this.sent.push(text)
        return Promise.resolve()
    }

    vote(userId: string, option: number) {
        this.emit(
            'message',
            this.channels[0],
            `user${userId}`,
            `!vote${option}`,
            {
                userInfo: {
                    displayName: `User${userId}`,
                    userId,
                    userName: `user${userId}`,
                },
            }
        )
    }

    private on(event: string, listener: Listener) {
        const set = this.listeners.get(event) ?? new Set()
        set.add(listener)
        this.listeners.set(event, set)
        return { unbind: () => void set.delete(listener) }
    }
}

function emit(name: string, payload: unknown) {
    for (const handler of (eventListeners.get(name) ?? new Set())
        .values()
        .toArray())
        handler({ payload })
}

await mock.module('@twurple/chat', () => ({ ChatClient: FakeChatClient }))

const { act, renderHook } = await import('@testing-library/react')
const { useStreamManager } = await import('./use-stream-manager.ts')

const SETTINGS: Settings = {
    twitch_channel: '#prosbase',
    twitch_client_id: 'client-id',
    twitch_oauth: 'oauth:twitch-secret',
}

function activeGame(id: number, region: string, names: string[]): ActiveGame {
    return {
        gameId: id,
        gameLength: 600,
        platformId: region,
        proPlayers: names.map(name => ({
            championId: 1,
            gameName: `${name}Riot`,
            leaguePoints: null,
            nationalities: [],
            photo: null,
            rank: null,
            role: null,
            rosterName: name,
            slug: name.toLowerCase(),
            tagLine: 'EUW',
        })),
        region,
    }
}

const ENCRYPTION_KEY = 'spectator-encryption-key'

interface HookProps {
    addLog: (msg: string) => void
    authenticated: boolean
    settings: null | Settings
    syncOverlay: SyncOverlay
}

async function advance(ms: number) {
    await act(async () => {
        jest.advanceTimersByTime(ms)
        await flush()
    })
}

function callsOf(command: string) {
    return invokeCalls.filter(call => call.command === command)
}

function deferred<T>() {
    let resolve!: (value: T) => void
    let reject!: (reason: unknown) => void
    const promise = new Promise<T>((res, rej) => {
        resolve = res
        reject = rej
    })
    return { promise, reject, resolve }
}

async function flush() {
    for (let i = 0; i < 50; i++) await Promise.resolve()
}

function httpError(message: string): CommandError {
    return { kind: 'http', message }
}

function liveGame(id: number, names: (null | string)[]): LiveGame {
    return {
        gameId: id,
        observers: { encryptionKey: ENCRYPTION_KEY },
        participants: names.map((name, i) => ({
            player: {
                rosterName: name,
                slug: name?.toLowerCase() ?? `pro-${i}`,
            },
        })),
        platformId: 'EUW1',
    }
}

function setup() {
    const logs: string[] = []
    const addLog = mock((msg: string) => void logs.push(msg))
    const overlay: DesktopOverlayState[] = []
    const syncOverlay = mock(
        (state: DesktopOverlayState) => void overlay.push(state)
    )
    const logout = mock(() => Promise.resolve())
    const updaterEvents: string[] = []
    const updater = {
        runEnded: mock((reason: string) => {
            updaterEvents.push(`runEnded:${reason}`)
            return Promise.resolve()
        }),
        streamStarted: mock(() => void updaterEvents.push('streamStarted')),
    }
    const updaterRef = { current: updater as unknown as AutoUpdater }

    const initialProps: HookProps = {
        addLog,
        authenticated: true,
        settings: SETTINGS,
        syncOverlay,
    }
    const hook = renderHook(
        (props: HookProps) =>
            useStreamManager({ ...props, logout, updaterRef }),
        {
            initialProps,
        }
    )

    const start = () => act(() => hook.result.current.handleStart())
    const stop = () => act(() => hook.result.current.handleStop())
    const chat = () => FakeChatClient.instances.at(-1)!

    return {
        addLog,
        chat,
        hook,
        logout,
        logs,
        overlay,
        start,
        stop,
        syncOverlay,
        updater,
        updaterEvents,
    }
}

async function started() {
    const ctx = setup()
    await ctx.start()
    await act(flush)
    return ctx
}

function unauthorizedError(message: string): CommandError {
    return { kind: 'unauthorized', message }
}

beforeEach(() => {
    jest.useFakeTimers()
    FakeChatClient.instances = []
    FakeChatClient.loginFails = false
    invokeCalls.length = 0
    invoke.mockClear()
    commands = {
        check_game_status: () => ({ active: true, gameLength: 900 }),
        fetch_active_games: () => [],
        fetch_live_game: () => liveGame(42, ['Caps', 'Faker']),
        kill_league: () => undefined,
        launch_spectator: () => 'Spectator launched',
        toggle_scoreboard: () => undefined,
        update_twitch_title: () => undefined,
    }
})

afterEach(() => {
    jest.useRealTimers()
})

describe('useStreamManager start', () => {
    test('refuses to start without a Twitch OAuth token', async () => {
        const { addLog, hook, logs, syncOverlay, updater } = setup()
        hook.rerender({
            addLog,
            authenticated: true,
            settings: { ...SETTINGS, twitch_oauth: '' },
            syncOverlay,
        })

        await act(() => hook.result.current.handleStart())

        expect(hook.result.current.running).toBe(false)
        expect(hook.result.current.status).toBe(
            'Missing OAuth token — check Settings'
        )
        expect(logs).toContain('ERROR: No Twitch OAuth token configured')
        expect(updater.streamStarted).not.toHaveBeenCalled()
        expect(FakeChatClient.instances).toHaveLength(0)
    })

    test('does nothing while logged out', async () => {
        const { addLog, hook, syncOverlay, updater } = setup()
        hook.rerender({
            addLog,
            authenticated: false,
            settings: SETTINGS,
            syncOverlay,
        })

        await act(() => hook.result.current.handleStart())

        expect(hook.result.current.running).toBe(false)
        expect(updater.streamStarted).not.toHaveBeenCalled()
    })

    test('connects to the channel, reports the run start and scans for games', async () => {
        const { chat, hook, logs, updaterEvents } = await started()

        expect(updaterEvents).toEqual(['streamStarted'])
        expect(chat().channels).toEqual(['prosbase'])
        expect(hook.result.current.running).toBe(true)
        expect(hook.result.current.connected).toBe(true)
        expect(logs).toContain('Starting stream manager...')
        expect(callsOf('fetch_active_games')).toEqual([
            { args: {}, command: 'fetch_active_games' },
        ])
        expect(hook.result.current.status).toBe('No active pro games found')
    })

    test('a failed Twitch login ends the run as connect-failed', async () => {
        FakeChatClient.loginFails = true
        const { hook, logs, updaterEvents } = await started()

        expect(hook.result.current.running).toBe(false)
        expect(hook.result.current.status).toBe('Connection failed')
        expect(logs).toContain(
            'Twitch connection failed: Login authentication failed'
        )
        expect(updaterEvents).toEqual([
            'streamStarted',
            'runEnded:connect-failed',
        ])
        expect(callsOf('fetch_active_games')).toHaveLength(0)
    })

    test('scans again every minute while nothing is being watched', async () => {
        await started()
        expect(callsOf('fetch_active_games')).toHaveLength(1)

        await advance(60000)
        expect(callsOf('fetch_active_games')).toHaveLength(2)

        await advance(60000)
        expect(callsOf('fetch_active_games')).toHaveLength(3)
    })

    test('a failed scan is logged and the run keeps going', async () => {
        commands.fetch_active_games = () =>
            rejectCommand(httpError('API error: 502'))
        const { hook, logs } = await started()

        expect(logs).toContain('Scan failed: API error: 502')
        expect(hook.result.current.running).toBe(true)
    })
})

describe('useStreamManager spectating', () => {
    test('a single live game is spectated straight away', async () => {
        commands.fetch_active_games = () => [
            activeGame(42, 'euw', ['Caps', 'Faker']),
        ]
        const { chat, hook, logs, overlay } = await started()

        expect(logs).toContain('Only 1 game — auto-spectating')
        expect(callsOf('fetch_live_game').map(call => call.args)).toEqual([
            { gameName: 'CapsRiot', region: 'euw', tagLine: 'EUW' },
        ])
        expect(invokeCalls.map(call => call.command)).toEqual([
            'fetch_active_games',
            'fetch_live_game',
            'kill_league',
            'launch_spectator',
            'update_twitch_title',
        ])
        expect(callsOf('launch_spectator').map(call => call.args)).toEqual([
            { encryptionKey: ENCRYPTION_KEY, gameId: 42, platformId: 'EUW1' },
        ])
        expect(callsOf('update_twitch_title').map(call => call.args)).toEqual([
            {
                channel: '#prosbase',
                clientId: 'client-id',
                title: 'SoloQ: Caps, Faker',
            },
        ])
        expect(hook.result.current.status).toBe('Spectating')
        expect(hook.result.current.currentGame).toBe('EUW1 — Caps, Faker')
        expect(overlay.at(-1)).toEqual({
            gameName: 'CapsRiot',
            mode: 'spectating',
            region: 'euw',
            tagLine: 'EUW',
        })
        expect(chat().sent).toEqual([
            'Watch The Legends: https://prosbase.com/player/caps, https://prosbase.com/player/faker',
        ])
        expect(logs).toContain('Game monitor started (checking every 30s)')
    })

    test('the encryption key reaches the launch and never the activity log', async () => {
        commands.fetch_active_games = () => [activeGame(42, 'euw', ['Caps'])]
        const { logs } = await started()

        expect(callsOf('launch_spectator')).toHaveLength(1)
        expect(logs).toContain('Spectator launched')
        expect(logs.filter(l => l.includes(ENCRYPTION_KEY))).toEqual([])
    })

    test('a pro without a roster name is left out of the title and the current game', async () => {
        commands.fetch_active_games = () => [activeGame(42, 'euw', ['Caps'])]
        commands.fetch_live_game = () => liveGame(42, [null, 'Faker'])
        const { hook } = await started()

        expect(
            callsOf('update_twitch_title').map(call => call.args.title)
        ).toEqual(['SoloQ: Faker'])
        expect(hook.result.current.currentGame).toBe('EUW1 — Faker')
    })

    test('a game with no named pro keeps the poll label', async () => {
        commands.fetch_active_games = () => [activeGame(42, 'euw', ['Caps'])]
        commands.fetch_live_game = () => liveGame(42, [null])
        const { hook } = await started()

        expect(
            callsOf('update_twitch_title').map(call => call.args.title)
        ).toEqual(['SoloQ: EUW — Caps'])
        expect(hook.result.current.currentGame).toBe('EUW — Caps')
    })

    test('a League of Legends that cannot be closed stops the spectate before launching', async () => {
        commands.fetch_active_games = () => [activeGame(42, 'euw', ['Caps'])]
        commands.kill_league = () =>
            rejectCommand({
                kind: 'platform',
                message: 'League of Legends is still running after 10s',
            })
        const { hook, logs } = await started()

        expect(callsOf('launch_spectator')).toHaveLength(0)
        expect(logs).toContain(
            'Could not close League of Legends: League of Legends is still running after 10s'
        )
        expect(hook.result.current.status).toBe('Spectate failed')

        commands.kill_league = () => undefined
        await advance(60000)
        expect(callsOf('launch_spectator')).toHaveLength(1)
    })

    test('a spectator that closes right after starting is logged and shown', async () => {
        commands.fetch_active_games = () => [activeGame(42, 'euw', ['Caps'])]
        const { hook, logs } = await started()

        await act(async () => {
            emit(
                'spectator-exited',
                'League of Legends closed right after starting (exit status: 1)'
            )
            await flush()
        })

        expect(logs).toContain(
            'League of Legends closed right after starting (exit status: 1)'
        )
        expect(hook.result.current.status).toBe(
            'Spectator closed: check League of Legends'
        )
    })

    test('a game that is no longer live is reported and not launched', async () => {
        commands.fetch_active_games = () => [activeGame(42, 'euw', ['Caps'])]
        commands.fetch_live_game = () => null
        const { hook, logs } = await started()

        expect(logs).toContain('Game not found or ended')
        expect(hook.result.current.status).toBe('Game not found')
        expect(callsOf('launch_spectator')).toHaveLength(0)
    })

    test('a failed live-game fetch is reported as a failure, not a missing game, and retried on the next scan', async () => {
        commands.fetch_active_games = () => [activeGame(42, 'euw', ['Caps'])]
        commands.fetch_live_game = () =>
            rejectCommand(
                httpError('Live game check failed: 500 Internal Server Error')
            )
        const { hook, logs } = await started()

        expect(logs).toContain(
            'Spectate failed: Live game check failed: 500 Internal Server Error'
        )
        expect(logs).not.toContain('Game not found or ended')
        expect(hook.result.current.status).toBe('Spectate failed')
        expect(callsOf('kill_league')).toHaveLength(0)
        expect(callsOf('launch_spectator')).toHaveLength(0)

        commands.fetch_live_game = () => liveGame(42, ['Caps'])
        await advance(60000)
        expect(callsOf('fetch_live_game')).toHaveLength(2)
        expect(hook.result.current.status).toBe('Spectating')
    })

    test('a failed launch is reported and the game can be tried again on the next scan', async () => {
        commands.fetch_active_games = () => [activeGame(42, 'euw', ['Caps'])]
        commands.launch_spectator = () => {
            throw new Error('Riot client missing')
        }
        const { hook, logs } = await started()

        expect(logs).toContain('Spectate failed: Riot client missing')
        expect(hook.result.current.status).toBe('Spectate failed')

        await advance(60000)
        expect(callsOf('fetch_live_game')).toHaveLength(2)
    })

    test('the monitor checks the game every 30s and toggles the scoreboard every 15s', async () => {
        commands.fetch_active_games = () => [activeGame(42, 'euw', ['Caps'])]
        const { overlay } = await started()
        const overlayBefore = overlay.length

        await advance(15000)
        expect(callsOf('toggle_scoreboard')).toHaveLength(1)
        expect(callsOf('check_game_status')).toHaveLength(0)

        await advance(15000)
        expect(callsOf('toggle_scoreboard')).toHaveLength(2)
        expect(callsOf('check_game_status')).toEqual([
            {
                args: { gameName: 'CapsRiot', region: 'euw', tagLine: 'EUW' },
                command: 'check_game_status',
            },
        ])
        expect(overlay.slice(overlayBefore)).toEqual([
            {
                gameName: 'CapsRiot',
                mode: 'spectating',
                region: 'euw',
                tagLine: 'EUW',
            },
        ])
    })

    test('no scan runs while a game is being watched', async () => {
        commands.fetch_active_games = () => [activeGame(42, 'euw', ['Caps'])]
        await started()

        await advance(120000)
        expect(callsOf('fetch_active_games')).toHaveLength(1)
    })

    test('a game that ends goes back to scanning after the 3 minute spectator delay', async () => {
        commands.fetch_active_games = () => [activeGame(42, 'euw', ['Caps'])]
        const { hook, logs } = await started()

        commands.check_game_status = () => ({ active: false, gameLength: null })
        await advance(30000)

        expect(logs).toContain(
            'Game ended — waiting 3 minutes for spectator delay...'
        )
        const checksAtEnd = callsOf('check_game_status').length
        const togglesAtEnd = callsOf('toggle_scoreboard').length

        await advance(179000)
        expect(callsOf('check_game_status')).toHaveLength(checksAtEnd)
        expect(callsOf('toggle_scoreboard')).toHaveLength(togglesAtEnd)
        expect(callsOf('fetch_active_games')).toHaveLength(1)

        commands.check_game_status = () => ({ active: true, gameLength: 30 })
        await advance(1000)

        expect(logs).toContain(
            'Spectator delay over — scanning for new games...'
        )
        expect(callsOf('fetch_active_games')).toHaveLength(2)

        expect(callsOf('fetch_live_game')).toHaveLength(2)
        expect(hook.result.current.status).toBe('Spectating')
    })

    test('a failed live-game check keeps spectating and is logged once per streak', async () => {
        commands.fetch_active_games = () => [activeGame(42, 'euw', ['Caps'])]
        const { hook, logs } = await started()

        commands.check_game_status = () =>
            rejectCommand(
                httpError('Game status check failed: 502 Bad Gateway')
            )
        await advance(30000)
        await advance(30000)
        await advance(30000)

        expect(
            logs.filter(l =>
                l.startsWith('Game status check failed, still spectating')
            )
        ).toEqual([
            'Game status check failed, still spectating: Game status check failed: 502 Bad Gateway',
        ])
        expect(callsOf('check_game_status')).toHaveLength(3)
        expect(logs).not.toContain(
            'Game ended — waiting 3 minutes for spectator delay...'
        )
        expect(hook.result.current.status).toBe('Spectating')
        expect(callsOf('fetch_active_games')).toHaveLength(1)

        commands.check_game_status = () => ({ active: true, gameLength: 900 })
        await advance(30000)
        commands.check_game_status = () =>
            rejectCommand(
                httpError('Game status check failed: 502 Bad Gateway')
            )
        await advance(30000)
        expect(
            logs.filter(l =>
                l.startsWith('Game status check failed, still spectating')
            )
        ).toHaveLength(2)
    })
})

describe('useStreamManager poll', () => {
    const games = [
        activeGame(1, 'euw', ['Caps']),
        activeGame(2, 'kr', ['Faker', 'Zeus', 'Oner', 'Gumayusi']),
    ]

    test('several games start a 45s poll, and the winner is spectated', async () => {
        commands.fetch_active_games = () => games
        commands.fetch_live_game = args =>
            args.region === 'kr'
                ? liveGame(2, ['Faker'])
                : liveGame(1, ['Caps'])
        const { chat, hook, logs, overlay } = await started()

        expect(logs).toContain('Starting poll with 2 games')
        expect(hook.result.current.poll?.status).toBe('active')
        expect(hook.result.current.poll?.options.map(o => o.label)).toEqual([
            'EUW — Caps',
            'KR — Faker, Zeus, Oner +1',
        ])
        expect(overlay.at(-1)).toMatchObject({
            activeGames: games,
            mode: 'poll',
        })

        await act(async () => {
            chat().vote('1', 2)
            chat().vote('2', 2)
            await flush()
        })

        await advance(44900)
        expect(hook.result.current.poll?.status).toBe('active')
        expect(callsOf('fetch_live_game')).toHaveLength(0)

        await advance(100)

        expect(
            callsOf('fetch_live_game').map(call => call.args.region)
        ).toEqual(['kr'])
        expect(hook.result.current.status).toBe('Spectating')
        expect(hook.result.current.poll?.status).toBe('ended')

        await advance(9900)
        expect(hook.result.current.poll?.status).toBe('ended')
        await advance(100)
        expect(hook.result.current.poll?.status).toBe('idle')
    })

    test('no scan runs while a poll is active', async () => {
        commands.fetch_active_games = () => games
        await started()

        await advance(40000)
        expect(callsOf('fetch_active_games')).toHaveLength(1)
    })
})

describe('useStreamManager stop', () => {
    test('Stop ends the Twitch connection, the timers and the run, then reports it stopped', async () => {
        commands.fetch_active_games = () => [activeGame(42, 'euw', ['Caps'])]
        const { chat, hook, logs, overlay, stop, updaterEvents } =
            await started()

        await stop()

        expect(chat().quitCalls).toBeGreaterThan(0)
        expect(hook.result.current.running).toBe(false)
        expect(hook.result.current.connected).toBe(false)
        expect(hook.result.current.status).toBe('Stopped')
        expect(hook.result.current.currentGame).toBeNull()
        expect(hook.result.current.poll).toBeNull()
        expect(overlay.at(-1)).toEqual({ mode: 'idle' })
        expect(logs.at(-1)).toBe('Stream manager stopped')
        expect(updaterEvents).toEqual(['streamStarted', 'runEnded:stopped'])

        const callsAtStop = invokeCalls.length
        await advance(600000)
        expect(invokeCalls).toHaveLength(callsAtStop)
    })

    test('Stop during the spectator delay cancels the rescan', async () => {
        commands.fetch_active_games = () => [activeGame(42, 'euw', ['Caps'])]
        commands.check_game_status = () => ({ active: false, gameLength: null })
        const { logs, stop } = await started()

        await advance(30000)
        await stop()
        await advance(180000)

        expect(logs).not.toContain(
            'Spectator delay over — scanning for new games...'
        )
        expect(callsOf('fetch_active_games')).toHaveLength(1)
    })

    test('Stop cancels a spectate that is still fetching the game', async () => {
        const pending = deferred<LiveGame>()
        commands.fetch_active_games = () => [activeGame(42, 'euw', ['Caps'])]
        commands.fetch_live_game = () => pending.promise
        const { hook, stop } = await started()

        expect(hook.result.current.status).toBe('Fetching game data...')
        await stop()

        await act(async () => {
            pending.resolve(liveGame(42, ['Caps']))
            await flush()
        })

        expect(callsOf('kill_league')).toHaveLength(0)
        expect(callsOf('launch_spectator')).toHaveLength(0)
        expect(hook.result.current.status).toBe('Stopped')
    })

    test('Stop cancels a spectate that is waiting for League to close', async () => {
        const pending = deferred<undefined>()
        commands.fetch_active_games = () => [activeGame(42, 'euw', ['Caps'])]
        commands.kill_league = () => pending.promise
        const { stop } = await started()

        await stop()
        await act(async () => {
            pending.resolve(undefined)
            await flush()
        })

        expect(callsOf('launch_spectator')).toHaveLength(0)
    })

    test('a live-game check that answers after Stop is ignored', async () => {
        const ended = deferred<{ active: boolean; gameLength: null | number }>()
        commands.fetch_active_games = () => [activeGame(42, 'euw', ['Caps'])]
        const { logs, stop } = await started()

        commands.check_game_status = () => ended.promise
        await advance(30000)
        await stop()
        await act(async () => {
            ended.resolve({ active: false, gameLength: null })
            await flush()
        })
        await advance(180000)

        expect(logs).not.toContain(
            'Game ended — waiting 3 minutes for spectator delay...'
        )
        expect(callsOf('fetch_active_games')).toHaveLength(1)
    })

    test('a 401 from a live-game check that answers after Stop does not log out', async () => {
        const unauthorized = deferred<never>()
        commands.fetch_active_games = () => [activeGame(42, 'euw', ['Caps'])]
        const { logout, logs, stop, updaterEvents } = await started()

        commands.check_game_status = () => unauthorized.promise
        await advance(30000)
        await stop()
        await act(async () => {
            unauthorized.reject(
                unauthorizedError('Game status check failed: 401 Unauthorized')
            )
            await flush()
        })

        expect(logs).not.toContain('Auth expired')
        expect(logout).not.toHaveBeenCalled()
        expect(updaterEvents).toEqual(['streamStarted', 'runEnded:stopped'])
    })

    test('Stop cancels a spectate that is waiting for the launch', async () => {
        const pending = deferred<string>()
        commands.fetch_active_games = () => [activeGame(42, 'euw', ['Caps'])]
        commands.launch_spectator = () => pending.promise
        const { hook, stop } = await started()

        await stop()
        await act(async () => {
            pending.resolve('Spectator launched')
            await flush()
        })
        await advance(60000)

        expect(hook.result.current.status).toBe('Stopped')
        expect(hook.result.current.currentGame).toBeNull()
        expect(callsOf('check_game_status')).toHaveLength(0)
        expect(callsOf('update_twitch_title')).toHaveLength(0)
    })

    test('unmounting clears the timers and leaves Twitch', async () => {
        commands.fetch_active_games = () => [activeGame(42, 'euw', ['Caps'])]
        const { chat, hook } = await started()

        hook.unmount()
        const callsAtUnmount = invokeCalls.length
        await act(async () => {
            jest.advanceTimersByTime(600000)
            await flush()
        })

        expect(chat().quitCalls).toBeGreaterThan(0)
        expect(invokeCalls).toHaveLength(callsAtUnmount)
    })
})

describe('useStreamManager expired session', () => {
    test('a 401 from the live-game check logs out once', async () => {
        commands.fetch_active_games = () => [activeGame(42, 'euw', ['Caps'])]
        const { chat, hook, logout, logs, overlay, updaterEvents } =
            await started()

        commands.check_game_status = () =>
            rejectCommand(
                unauthorizedError('Game status check failed: 401 Unauthorized')
            )
        await advance(30000)

        expect(logs.filter(l => l === 'Auth expired')).toHaveLength(1)
        expect(logout).toHaveBeenCalledTimes(1)
        expect(hook.result.current.running).toBe(false)
        expect(hook.result.current.status).toBe('Idle')
        expect(overlay.at(-1)).toEqual({ mode: 'idle' })
        expect(chat().quitCalls).toBeGreaterThan(0)
        expect(updaterEvents).toEqual([
            'streamStarted',
            'runEnded:auth-expired',
        ])

        const callsAfterLogout = invokeCalls.length
        await advance(600000)
        expect(invokeCalls).toHaveLength(callsAfterLogout)
        expect(logs.filter(l => l === 'Auth expired')).toHaveLength(1)
    })

    test('a 401 from the scan logs out once', async () => {
        commands.fetch_active_games = () =>
            rejectCommand(unauthorizedError('API error: 401'))
        const { hook, logout, logs, updaterEvents } = await started()

        expect(logs.filter(l => l === 'Auth expired')).toHaveLength(1)
        expect(logout).toHaveBeenCalledTimes(1)
        expect(logs.some(l => l.startsWith('Scan failed'))).toBe(false)
        expect(hook.result.current.running).toBe(false)
        expect(updaterEvents).toEqual([
            'streamStarted',
            'runEnded:auth-expired',
        ])

        await advance(600000)
        expect(callsOf('fetch_active_games')).toHaveLength(1)
    })
})

describe('useStreamManager latest callbacks', () => {
    test('the rescan after a game uses the latest render, the monitor and the minute scan keep theirs', async () => {
        commands.fetch_active_games = () => [activeGame(42, 'euw', ['Caps'])]
        const { hook, logs, syncOverlay } = await started()

        const laterLogs: string[] = []
        const laterAddLog = (msg: string) => void laterLogs.push(msg)
        hook.rerender({
            addLog: laterAddLog,
            authenticated: true,
            settings: SETTINGS,
            syncOverlay,
        })

        commands.check_game_status = () => ({ active: false, gameLength: null })
        commands.fetch_active_games = () => []
        await advance(30000)
        await advance(180000)

        expect(logs).toContain(
            'Game ended — waiting 3 minutes for spectator delay...'
        )
        expect(logs).toContain(
            'Spectator delay over — scanning for new games...'
        )
        expect(laterLogs).not.toContain(
            'Spectator delay over — scanning for new games...'
        )
        expect(hook.result.current.status).toBe('No active pro games found')

        commands.fetch_active_games = () =>
            rejectCommand(httpError('API error: 502'))
        await advance(60000)
        expect(
            logs.filter(l => l === 'Scan failed: API error: 502')
        ).toHaveLength(1)
        expect(laterLogs).not.toContain('Scan failed: API error: 502')
    })

    test('the rescan after a game logs through the latest addLog', async () => {
        commands.fetch_active_games = () => [activeGame(42, 'euw', ['Caps'])]
        const { hook, logs, syncOverlay } = await started()

        const laterLogs: string[] = []
        hook.rerender({
            addLog: msg => void laterLogs.push(msg),
            authenticated: true,
            settings: SETTINGS,
            syncOverlay,
        })

        commands.check_game_status = () => ({ active: false, gameLength: null })
        commands.fetch_active_games = () => [
            activeGame(7, 'kr', ['Faker']),
            activeGame(8, 'kr', ['Zeus']),
        ]
        await advance(30000)
        await advance(180000)

        expect(laterLogs).toContain('Found 2 active pro game(s)')
        expect(logs).not.toContain('Found 2 active pro game(s)')
    })
})
