import { type RefObject, useCallback, useEffect, useRef, useState } from 'react'

import type { ActiveGame, Settings } from '../../tauri/commands.ts'
import type { AutoUpdater } from '../updater/updater.ts'
import type { BotEvent, PollOption, PollState } from './twitch-bot.ts'
import type { SyncOverlay } from './use-overlay-sync.ts'

import {
    commands,
    errorMessage,
    onSpectatorExited,
} from '../../tauri/commands.ts'
import { GameMonitor } from './game-monitor.ts'
import { TwitchStreamBot } from './twitch-bot.ts'
import { useGameScan } from './use-game-scan.ts'
import { useTwitchBotState } from './use-twitch-bot-state.ts'

interface StartOptions {
    addLog: (msg: string) => void
    authenticated: boolean
    botRef: RefObject<null | TwitchStreamBot>
    currentGameOptionRef: RefObject<null | PollOption>
    handleBotEvent: (event: BotEvent) => void
    lastSpectatedRef: RefObject<null | string>
    pollResetTimerRef: RefObject<null | ReturnType<typeof setTimeout>>
    scanForGames: (settings: Settings, bot: TwitchStreamBot) => Promise<void>
    scanIntervalRef: RefObject<null | ReturnType<typeof setInterval>>
    setRunning: (running: boolean) => void
    setStatus: (status: string) => void
    settings: null | Settings
    spectateGame: (
        option: PollOption,
        settings: Settings,
        bot: TwitchStreamBot
    ) => Promise<void>
    updaterRef: RefObject<AutoUpdater | null>
}

interface StreamManagerOptions {
    addLog: (msg: string) => void
    authenticated: boolean
    logout: () => Promise<void>
    settings: null | Settings
    syncOverlay: SyncOverlay
    updaterRef: RefObject<AutoUpdater | null>
}

interface TeardownOptions {
    addLog: (msg: string) => void
    botRef: RefObject<null | TwitchStreamBot>
    currentGameOptionRef: RefObject<null | PollOption>
    lastSpectatedRef: RefObject<null | string>
    logout: () => Promise<void>
    monitor: GameMonitor
    pollResetTimerRef: RefObject<null | ReturnType<typeof setTimeout>>
    scanIntervalRef: RefObject<null | ReturnType<typeof setInterval>>
    setConnected: (connected: boolean) => void
    setCurrentGame: (game: null | string) => void
    setPoll: (poll: null | PollState) => void
    setRunning: (running: boolean) => void
    setStatus: (status: string) => void
    syncOverlay: SyncOverlay
    updaterRef: RefObject<AutoUpdater | null>
}

export function useStreamManager({
    addLog,
    authenticated,
    logout,
    settings,
    syncOverlay,
    updaterRef,
}: StreamManagerOptions) {
    const [running, setRunning] = useState(false)
    const [status, setStatus] = useState('Idle')
    const [currentGame, setCurrentGame] = useState<null | string>(null)
    const [monitor] = useState(() => new GameMonitor(commands))
    const botRef = useRef<null | TwitchStreamBot>(null)
    const scanIntervalRef = useRef<null | ReturnType<typeof setInterval>>(null)
    const pollResetTimerRef = useRef<null | ReturnType<typeof setTimeout>>(null)
    const lastSpectatedRef = useRef<null | string>(null)
    const currentGameOptionRef = useRef<null | PollOption>(null)
    const activeGamesRef = useRef<ActiveGame[]>([])

    const { connected, handleBotEvent, poll, setConnected, setPoll } =
        useTwitchBotState(addLog, syncOverlay, activeGamesRef)

    const { handleAuthExpired, stopTimers, teardown } = useStreamTeardown({
        addLog,
        botRef,
        currentGameOptionRef,
        lastSpectatedRef,
        logout,
        monitor,
        pollResetTimerRef,
        scanIntervalRef,
        setConnected,
        setCurrentGame,
        setPoll,
        setRunning,
        setStatus,
        syncOverlay,
        updaterRef,
    })

    const { scanForGames, spectateGame } = useGameScan({
        activeGamesRef,
        addLog,
        botRef,
        currentGameOptionRef,
        lastSpectatedRef,
        monitor,
        onAuthExpired: handleAuthExpired,
        setCurrentGame,
        setStatus,
        syncOverlay,
    })

    const handleStart = useStreamStart({
        addLog,
        authenticated,
        botRef,
        currentGameOptionRef,
        handleBotEvent,
        lastSpectatedRef,
        pollResetTimerRef,
        scanForGames,
        scanIntervalRef,
        setRunning,
        setStatus,
        settings,
        spectateGame,
        updaterRef,
    })

    const handleStop = useCallback(() => {
        teardown()
        setStatus('Stopped')
        addLog('Stream manager stopped')

        void updaterRef.current?.runEnded('stopped')
    }, [addLog, teardown, updaterRef])

    useSpectatorExitNotice(addLog, setStatus)

    useDisconnectOnUnmount(botRef, stopTimers)

    return {
        connected,
        currentGame,
        handleAuthExpired,
        handleStart,
        handleStop,
        poll,
        running,
        status,
    }
}

function useDisconnectOnUnmount(
    botRef: RefObject<null | TwitchStreamBot>,
    stopTimers: () => void
) {
    const disconnectBot = useCallback(() => {
        botRef.current?.disconnect()
    }, [botRef])

    useEffect(() => {
        return () => {
            stopTimers()
            disconnectBot()
        }
    }, [disconnectBot, stopTimers])
}

function useSpectatorExitNotice(
    addLog: (msg: string) => void,
    setStatus: (status: string) => void
) {
    useEffect(() => {
        const unlisten = onSpectatorExited(message => {
            addLog(message)
            setStatus('Spectator closed: check League of Legends')
        })
        return () => {
            unlisten
                .then(stop => {
                    stop()
                })
                .catch((err: unknown) => {
                    addLog(`Spectator watch failed: ${errorMessage(err)}`)
                })
        }
    }, [addLog, setStatus])
}

function useStreamStart({
    addLog,
    authenticated,
    botRef,
    currentGameOptionRef,
    handleBotEvent,
    lastSpectatedRef,
    pollResetTimerRef,
    scanForGames,
    scanIntervalRef,
    setRunning,
    setStatus,
    settings,
    spectateGame,
    updaterRef,
}: StartOptions) {
    return useCallback(async () => {
        if (!settings || !authenticated) return

        if (!settings.twitch_oauth) {
            addLog('ERROR: No Twitch OAuth token configured')
            setStatus('Missing OAuth token — check Settings')
            return
        }

        setRunning(true)
        updaterRef.current?.streamStarted()
        setStatus('Connecting to Twitch...')
        addLog('Starting stream manager...')
        lastSpectatedRef.current = null

        const bot = new TwitchStreamBot(event => {
            handleBotEvent(event)
            if (event.type !== 'poll-ended' || botRef.current !== bot) return

            const winner = event.poll.options.find(
                o => o.index === event.poll.winner
            )
            if (winner) {
                spectateGame(winner, settings, bot)
                    .then(() => {
                        if (botRef.current !== bot) return
                        pollResetTimerRef.current = setTimeout(() => {
                            pollResetTimerRef.current = null
                            bot.resetPoll()
                        }, 10000)
                    })
                    .catch((err: unknown) => {
                        addLog(`Spectate failed: ${errorMessage(err)}`)
                    })
            }
        })
        botRef.current = bot

        try {
            await bot.connect(settings.twitch_oauth, settings.twitch_channel)
        } catch (err) {
            if (botRef.current !== bot) return
            botRef.current = null
            addLog(`Twitch connection failed: ${errorMessage(err)}`)
            setStatus('Connection failed')
            setRunning(false)
            void updaterRef.current?.runEnded('connect-failed')
            return
        }
        if (botRef.current !== bot) return

        scanForGames(settings, bot).catch((err: unknown) => {
            addLog(`Scan failed: ${errorMessage(err)}`)
        })
        scanIntervalRef.current = setInterval(() => {
            if (
                bot.getPoll().status === 'idle' &&
                !currentGameOptionRef.current
            ) {
                scanForGames(settings, bot).catch((err: unknown) => {
                    addLog(`Scan failed: ${errorMessage(err)}`)
                })
            }
        }, 60000)
    }, [
        addLog,
        authenticated,
        botRef,
        currentGameOptionRef,
        handleBotEvent,
        lastSpectatedRef,
        pollResetTimerRef,
        scanForGames,
        scanIntervalRef,
        setRunning,
        setStatus,
        settings,
        spectateGame,
        updaterRef,
    ])
}

function useStreamTeardown({
    addLog,
    botRef,
    currentGameOptionRef,
    lastSpectatedRef,
    logout,
    monitor,
    pollResetTimerRef,
    scanIntervalRef,
    setConnected,
    setCurrentGame,
    setPoll,
    setRunning,
    setStatus,
    syncOverlay,
    updaterRef,
}: TeardownOptions) {
    const stopTimers = useCallback(() => {
        monitor.stop()
        if (scanIntervalRef.current) {
            clearInterval(scanIntervalRef.current)
            scanIntervalRef.current = null
        }
        if (pollResetTimerRef.current) {
            clearTimeout(pollResetTimerRef.current)
            pollResetTimerRef.current = null
        }
    }, [monitor, pollResetTimerRef, scanIntervalRef])

    const teardown = useCallback(() => {
        const bot = botRef.current
        botRef.current = null

        setRunning(false)
        setConnected(false)
        stopTimers()
        lastSpectatedRef.current = null
        currentGameOptionRef.current = null
        setCurrentGame(null)
        setPoll(null)
        syncOverlay({ mode: 'idle' })

        bot?.disconnect()
    }, [
        botRef,
        currentGameOptionRef,
        lastSpectatedRef,
        stopTimers,
        syncOverlay,
        setConnected,
        setCurrentGame,
        setPoll,
        setRunning,
    ])

    const handleAuthExpired = useCallback((): Promise<void> => {
        addLog('Auth expired')
        setStatus('Idle')

        void logout()
        teardown()
        void updaterRef.current?.runEnded('auth-expired')
        return Promise.resolve()
    }, [addLog, teardown, logout, updaterRef, setStatus])

    return { handleAuthExpired, stopTimers, teardown }
}
