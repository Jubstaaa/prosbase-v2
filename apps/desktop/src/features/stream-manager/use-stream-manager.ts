import { type RefObject, useCallback, useEffect, useRef, useState } from 'react'
import { TwitchStreamBot } from './twitch-bot.ts'
import { GameMonitor } from './game-monitor.ts'
import type { AutoUpdater } from '../updater/updater.ts'
import { commands, errorMessage, onSpectatorExited } from '../../tauri/commands.ts'
import type { ActiveGame, Settings } from '../../tauri/commands.ts'
import type { PollOption } from './twitch-bot.ts'
import type { SyncOverlay } from './use-overlay-sync.ts'
import { useGameScan } from './use-game-scan.ts'
import { useTwitchBotState } from './use-twitch-bot-state.ts'

interface StreamManagerOptions {
    settings: Settings | null
    authenticated: boolean
    logout: () => Promise<void>
    updaterRef: RefObject<AutoUpdater | null>
    addLog: (msg: string) => void
    syncOverlay: SyncOverlay
}

export function useStreamManager({ settings, authenticated, logout, updaterRef, addLog, syncOverlay }: StreamManagerOptions) {
    const [running, setRunning] = useState(false)
    const [status, setStatus] = useState('Idle')
    const [currentGame, setCurrentGame] = useState<string | null>(null)
    const [monitor] = useState(() => new GameMonitor(commands))
    const botRef = useRef<TwitchStreamBot | null>(null)
    const scanIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null)
    const pollResetTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
    const lastSpectatedRef = useRef<string | null>(null)
    const currentGameOptionRef = useRef<PollOption | null>(null)
    const activeGamesRef = useRef<ActiveGame[]>([])

    const { connected, setConnected, poll, setPoll, handleBotEvent } = useTwitchBotState(addLog, syncOverlay, activeGamesRef)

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
    }, [monitor])

    // A run is identified by its bot: Start creates one and teardown drops it, so anything
    // still awaiting can tell that it was cancelled by comparing against botRef.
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
    }, [stopTimers, syncOverlay, setConnected, setPoll])

    // Returns a promise because the game scan and monitor await their auth-expiry callback.
    const handleAuthExpired = useCallback((): Promise<void> => {
        addLog('Auth expired')
        setStatus('Idle')
        // logout() logs its own failures.
        void logout()
        teardown()
        void updaterRef.current?.runEnded('auth-expired')
        return Promise.resolve()
    }, [addLog, teardown, logout, updaterRef])

    const { scanForGames, spectateGame } = useGameScan({
        botRef,
        lastSpectatedRef,
        currentGameOptionRef,
        activeGamesRef,
        monitor,
        setStatus,
        setCurrentGame,
        addLog,
        syncOverlay,
        onAuthExpired: handleAuthExpired,
    })

    const handleStart = useCallback(async () => {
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

        // The poll winner and the minute scan below keep the callbacks of the render that pressed
        // Start for the whole run; only the rescan after a game picks up newer ones.
        const bot = new TwitchStreamBot((event) => {
            handleBotEvent(event)
            if (event.type !== 'poll-ended' || botRef.current !== bot) return

            const winner = event.poll.options.find((o) => o.index === event.poll.winner)
            if (winner) {
                spectateGame(winner, settings, bot)
                    .then(() => {
                        if (botRef.current !== bot) return
                        pollResetTimerRef.current = setTimeout(() => {
                            pollResetTimerRef.current = null
                            bot.resetPoll()
                        }, 10000)
                    })
                    .catch((err) => addLog(`Spectate failed: ${errorMessage(err)}`))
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

        scanForGames(settings, bot).catch((err) => addLog(`Scan failed: ${errorMessage(err)}`))
        scanIntervalRef.current = setInterval(() => {
            if (bot.getPoll().status === 'idle' && !currentGameOptionRef.current) {
                scanForGames(settings, bot).catch((err) => addLog(`Scan failed: ${errorMessage(err)}`))
            }
        }, 60000)
    }, [settings, authenticated, handleBotEvent, scanForGames, spectateGame, addLog, updaterRef])

    const handleStop = useCallback(() => {
        teardown()
        setStatus('Stopped')
        addLog('Stream manager stopped')
        // Last, so the restart cannot cut the teardown short.
        void updaterRef.current?.runEnded('stopped')
    }, [addLog, teardown, updaterRef])

    useEffect(() => {
        const unlisten = onSpectatorExited((message) => {
            addLog(message)
            setStatus('Spectator closed: check League of Legends')
        })
        return () => {
            unlisten.then((stop) => stop()).catch((err: unknown) => addLog(`Spectator watch failed: ${errorMessage(err)}`))
        }
    }, [addLog])

    useEffect(() => {
        return () => {
            stopTimers()
            botRef.current?.disconnect()
        }
    }, [stopTimers])

    return { running, connected, poll, status, currentGame, handleStart, handleStop, handleAuthExpired }
}
