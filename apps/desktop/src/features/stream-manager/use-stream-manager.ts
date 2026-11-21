import { type Dispatch, type RefObject, type SetStateAction, useCallback, useEffect, useRef, useState } from 'react'
import { invoke } from '@tauri-apps/api/core'
import { TwitchStreamBot } from './twitch-bot.ts'
import { GameMonitor } from './game-monitor.ts'
import type { AutoUpdater } from '../updater/updater.ts'
import { errorMessage } from '../../tauri/commands.ts'
import type { ActiveGame, AppConfig } from '../../tauri/commands.ts'
import type { PollOption } from './twitch-bot.ts'
import type { SyncOverlay } from './use-overlay-sync.ts'
import { useGameScan } from './use-game-scan.ts'
import { useTwitchBotState } from './use-twitch-bot-state.ts'

interface StreamManagerOptions {
    config: AppConfig | null
    token: string | null
    setConfig: Dispatch<SetStateAction<AppConfig | null>>
    setToken: Dispatch<SetStateAction<string | null>>
    configRef: RefObject<AppConfig | null>
    updaterRef: RefObject<AutoUpdater | null>
    addLog: (msg: string) => void
    syncOverlay: SyncOverlay
}

export function useStreamManager({ config, token, setConfig, setToken, configRef, updaterRef, addLog, syncOverlay }: StreamManagerOptions) {
    const [running, setRunning] = useState(false)
    const [status, setStatus] = useState('Idle')
    const [currentGame, setCurrentGame] = useState<string | null>(null)
    const [monitor] = useState(() => new GameMonitor(invoke))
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
        setToken(null)

        // Read through the ref rather than this render's config, so settings saved since Start
        // survive the logout.
        const latest = configRef.current
        if (latest) {
            const cleared = { ...latest, auth_token: '' }
            setConfig(cleared)
            invoke<string[]>('save_config', { config: cleared })
                .then((warnings) => warnings.forEach(addLog))
                .catch((err) => addLog(`Config save failed: ${errorMessage(err)}`))
        }

        teardown()
        void updaterRef.current?.runEnded('auth-expired')
        return Promise.resolve()
    }, [addLog, teardown, setToken, setConfig, configRef, updaterRef])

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
        if (!config || !token) return

        if (!config.twitch_oauth) {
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
                spectateGame(winner, config, token, bot)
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
            await bot.connect(config.twitch_oauth, config.twitch_channel)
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

        scanForGames(config, token, bot).catch((err) => addLog(`Scan failed: ${errorMessage(err)}`))
        scanIntervalRef.current = setInterval(() => {
            if (bot.getPoll().status === 'idle' && !currentGameOptionRef.current) {
                scanForGames(config, token, bot).catch((err) => addLog(`Scan failed: ${errorMessage(err)}`))
            }
        }, 60000)
    }, [config, token, handleBotEvent, scanForGames, spectateGame, addLog, updaterRef])

    const handleStop = useCallback(() => {
        teardown()
        setStatus('Stopped')
        addLog('Stream manager stopped')
        // Last, so the restart cannot cut the teardown short.
        void updaterRef.current?.runEnded('stopped')
    }, [addLog, teardown, updaterRef])

    useEffect(() => {
        return () => {
            stopTimers()
            botRef.current?.disconnect()
        }
    }, [stopTimers])

    return { running, connected, poll, status, currentGame, handleStart, handleStop, handleAuthExpired }
}
