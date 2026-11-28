import { type RefObject, useCallback, useEffect, useRef, useState } from 'react'

import type { ActiveGame, Settings } from '../../tauri/commands.ts'
import type { AutoUpdater } from '../updater/updater.ts'
import type { PollOption } from './twitch-bot.ts'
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

interface StreamManagerOptions {
    addLog: (msg: string) => void
    authenticated: boolean
    logout: () => Promise<void>
    settings: null | Settings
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

    const handleAuthExpired = useCallback((): Promise<void> => {
        addLog('Auth expired')
        setStatus('Idle')

        void logout()
        teardown()
        void updaterRef.current?.runEnded('auth-expired')
        return Promise.resolve()
    }, [addLog, teardown, logout, updaterRef])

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
        settings,
        authenticated,
        handleBotEvent,
        scanForGames,
        spectateGame,
        addLog,
        updaterRef,
    ])

    const handleStop = useCallback(() => {
        teardown()
        setStatus('Stopped')
        addLog('Stream manager stopped')

        void updaterRef.current?.runEnded('stopped')
    }, [addLog, teardown, updaterRef])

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
    }, [addLog])

    useEffect(() => {
        return () => {
            stopTimers()
            botRef.current?.disconnect()
        }
    }, [stopTimers])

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
