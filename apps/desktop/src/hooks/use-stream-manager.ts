import { type Dispatch, type RefObject, type SetStateAction, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { invoke } from '@tauri-apps/api/core'
import { SITE_URL } from '@prosbase/ui'
import { TwitchStreamBot } from '../lib/twitch-bot.ts'
import { isAuthError } from '../lib/tauri.ts'
import { createFailureStreak } from '../lib/failure-streak.ts'
import type { AutoUpdater } from '../lib/updater.ts'
import type { ActiveGame, AppConfig, LiveGame } from '../lib/tauri.ts'
import type { PollOption } from '../lib/twitch-bot.ts'
import type { SyncOverlay } from './use-overlay-sync.ts'
import { useTwitchBotState } from './use-twitch-bot-state.ts'

type ScanForGames = (cfg: AppConfig, authToken: string, bot: TwitchStreamBot) => Promise<void>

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

function toPollOptions(games: ActiveGame[]): PollOption[] {
    return games.slice(0, 4).map((game, i) => {
        const playerNames = game.proPlayers.map((p) => p.rosterName)
        const playerSlugs = game.proPlayers.map((p) => p.slug)
        const firstPro = game.proPlayers[0]
        return {
            index: i + 1,
            label: `${game.platformId.toUpperCase()} — ${playerNames.slice(0, 3).join(', ')}${playerNames.length > 3 ? ` +${playerNames.length - 3}` : ''}`,
            players: playerNames,
            playerSlugs,
            region: game.region,
            gameName: firstPro.gameName,
            tagLine: firstPro.tagLine,
            votes: 0,
        }
    })
}

export function useStreamManager({ config, token, setConfig, setToken, configRef, updaterRef, addLog, syncOverlay }: StreamManagerOptions) {
    const [running, setRunning] = useState(false)
    const [status, setStatus] = useState('Idle')
    const [currentGame, setCurrentGame] = useState<string | null>(null)
    const botRef = useRef<TwitchStreamBot | null>(null)
    const scanIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null)
    const gameMonitorRef = useRef<ReturnType<typeof setInterval> | null>(null)
    const scoreboardCycleRef = useRef<ReturnType<typeof setInterval> | null>(null)
    const postGameTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
    const pollResetTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
    const lastSpectatedRef = useRef<string | null>(null)
    const currentGameOptionRef = useRef<PollOption | null>(null)
    const activeGamesRef = useRef<ActiveGame[]>([])
    // Scanning and the game monitor start each other, so the monitor reaches the scan
    // through a ref instead of naming a callback that is declared after it.
    const scanForGamesRef = useRef<ScanForGames | null>(null)

    const { connected, setConnected, poll, setPoll, handleBotEvent } = useTwitchBotState(addLog, syncOverlay, activeGamesRef)

    const stopGameMonitor = useCallback(() => {
        if (gameMonitorRef.current) {
            clearInterval(gameMonitorRef.current)
            gameMonitorRef.current = null
        }
        if (scoreboardCycleRef.current) {
            clearInterval(scoreboardCycleRef.current)
            scoreboardCycleRef.current = null
        }
        if (postGameTimerRef.current) {
            clearTimeout(postGameTimerRef.current)
            postGameTimerRef.current = null
        }
    }, [])

    const stopTimers = useCallback(() => {
        stopGameMonitor()
        if (scanIntervalRef.current) {
            clearInterval(scanIntervalRef.current)
            scanIntervalRef.current = null
        }
        if (pollResetTimerRef.current) {
            clearTimeout(pollResetTimerRef.current)
            pollResetTimerRef.current = null
        }
    }, [stopGameMonitor])

    // A run is identified by its bot: Start creates one and teardown drops it, so anything
    // still awaiting can tell that it was cancelled by comparing against botRef.
    const teardown = useCallback(async () => {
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

        await bot?.disconnect()
    }, [stopTimers, syncOverlay, setConnected, setPoll])

    const handleAuthExpired = useCallback(async () => {
        addLog('Auth expired')
        setStatus('Idle')
        setToken(null)

        const latest = configRef.current
        if (latest) {
            const cleared = { ...latest, auth_token: '' }
            setConfig(cleared)
            invoke<string[]>('save_config', { config: cleared })
                .then((warnings) => warnings.forEach(addLog))
                .catch((err) => addLog(`Config save failed: ${err}`))
        }

        await teardown()
        void updaterRef.current?.runEnded('auth-expired')
    }, [addLog, teardown, setToken, setConfig, configRef, updaterRef])

    const startGameMonitor = useCallback(
        (option: PollOption, cfg: AppConfig, authToken: string, bot: TwitchStreamBot) => {
            stopGameMonitor()
            currentGameOptionRef.current = option

            let statusCheckFailing = false
            const checkStatus = async (monitor: ReturnType<typeof setInterval>) => {
                try {
                    const status = await invoke<{ active: boolean; gameLength: number | null }>('check_game_status', {
                        token: authToken,
                        region: option.region,
                        gameName: option.gameName,
                        tagLine: option.tagLine,
                    })

                    if (gameMonitorRef.current !== monitor) return

                    if (status.active) {
                        syncOverlay({
                            mode: 'spectating',
                            gameName: option.gameName,
                            tagLine: option.tagLine,
                            region: option.region,
                        })
                    } else {
                        addLog('Game ended — waiting 3 minutes for spectator delay...')
                        stopGameMonitor()

                        postGameTimerRef.current = setTimeout(() => {
                            postGameTimerRef.current = null
                            addLog('Spectator delay over — scanning for new games...')
                            currentGameOptionRef.current = null
                            lastSpectatedRef.current = null

                            bot.resetPoll()
                            scanForGamesRef.current?.(cfg, authToken, bot).catch((err) => addLog(`Scan failed: ${err}`))
                        }, 180000)
                    }
                    statusCheckFailing = false
                } catch (err) {
                    if (gameMonitorRef.current !== monitor) return

                    if (isAuthError(err)) {
                        await handleAuthExpired()
                        return
                    }

                    // A failed status check says nothing about the game; keep spectating.
                    if (!statusCheckFailing) addLog(`Game status check failed, still spectating: ${err}`)
                    statusCheckFailing = true
                }
            }
            const monitor = setInterval(() => {
                checkStatus(monitor).catch((err) => addLog(`Game status check failed: ${err}`))
            }, 30000)
            gameMonitorRef.current = monitor

            const toggleFailures = createFailureStreak(addLog, 'Scoreboard toggle skipped')
            scoreboardCycleRef.current = setInterval(() => {
                invoke('toggle_scoreboard').then(toggleFailures.succeeded, toggleFailures.failed)
            }, 15000)

            addLog('Game monitor started (checking every 30s)')
            addLog('Scoreboard auto-toggle started (X every 15s)')
        },
        [stopGameMonitor, addLog, syncOverlay, handleAuthExpired],
    )

    const spectateGame = useCallback(
        async (option: PollOption, cfg: AppConfig, authToken: string, bot: TwitchStreamBot) => {
            const gameKey = `${option.region}:${option.gameName}:${option.tagLine}`
            if (lastSpectatedRef.current === gameKey) return
            lastSpectatedRef.current = gameKey

            setStatus('Fetching game data...')
            addLog(`Fetching live game: ${option.label}`)

            try {
                const game = await invoke<LiveGame | null>('fetch_live_game', {
                    region: option.region,
                    gameName: option.gameName,
                    tagLine: option.tagLine,
                })
                if (botRef.current !== bot) return

                if (!game?.gameId || !game?.observers?.encryptionKey || !game?.platformId) {
                    addLog('Game not found or ended')
                    setStatus('Game not found')
                    lastSpectatedRef.current = null
                    return
                }

                addLog('Killing existing LoL...')
                // kill_league now waits for the process to actually exit, so the old fixed 2s
                // sleep is gone — it was too short and let the next launch start on top of a
                // process that was still shutting down.
                await invoke('kill_league').catch((err) => addLog(`Kill warning: ${err}`))
                if (botRef.current !== bot) return

                addLog(`Launching spectator: ${game.platformId} game ${game.gameId}`)
                const result = await invoke<string>('launch_spectator', {
                    platformId: game.platformId,
                    encryptionKey: game.observers.encryptionKey,
                    gameId: game.gameId,
                })
                if (botRef.current !== bot) return

                const allProPlayers = (game.participants ?? []).flatMap((p) => (p.player ? [p.player] : []))
                const allNames = allProPlayers.map((p) => p.rosterName)
                const allSlugs = allProPlayers.map((p) => p.slug)

                setCurrentGame(allNames.length > 0 ? `${game.platformId} — ${allNames.join(', ')}` : option.label)
                setStatus('Spectating')
                addLog(result)

                syncOverlay({
                    mode: 'spectating',
                    gameName: option.gameName,
                    tagLine: option.tagLine,
                    region: option.region,
                })

                startGameMonitor(option, cfg, authToken, bot)

                if (cfg.twitch_client_id && cfg.twitch_oauth) {
                    const title = `SoloQ: ${allNames.join(', ')}`
                    invoke('update_twitch_title', {
                        clientId: cfg.twitch_client_id,
                        oauthToken: cfg.twitch_oauth,
                        channel: cfg.twitch_channel,
                        title,
                    })
                        .then(() => addLog(`Title updated: ${title}`))
                        .catch((err) => addLog(`Title update failed: ${err}`))
                }

                if (allSlugs.length > 0) {
                    const links = allSlugs.map((s) => `${SITE_URL}/player/${s}`).join(', ')
                    // say() logs its own send failures, and awaiting it would hold up the
                    // poll reset that follows this call.
                    void bot.say(`Watch The Legends: ${links}`)
                }
            } catch (err: any) {
                if (botRef.current !== bot) return
                addLog(`Spectate failed: ${err.message || err}`)
                setStatus('Spectate failed')
                lastSpectatedRef.current = null
            }
        },
        [addLog, startGameMonitor, syncOverlay],
    )

    const scanForGames = useCallback(
        async (cfg: AppConfig, authToken: string, bot: TwitchStreamBot) => {
            if (bot.getPoll().status === 'active') return

            setStatus('Scanning for pro games...')

            try {
                const games = await invoke<ActiveGame[]>('fetch_active_games', { token: authToken })
                if (botRef.current !== bot) return

                if (games.length === 0) {
                    setStatus('No active pro games found')
                    return
                }

                addLog(`Found ${games.length} active pro game(s)`)
                activeGamesRef.current = games

                const options = toPollOptions(games)

                if (options.length < 2) {
                    setStatus(`Only ${options.length} game found`)
                    if (options.length === 1) {
                        addLog('Only 1 game — auto-spectating')
                        await spectateGame(options[0], cfg, authToken, bot)
                    }
                    return
                }

                addLog(`Starting poll with ${options.length} games`)
                bot.startPoll(options, 45)
            } catch (err: any) {
                if (botRef.current !== bot) return

                if (isAuthError(err)) {
                    await handleAuthExpired()
                    return
                }
                addLog(`Scan failed: ${typeof err === 'string' ? err : err.message || ''}`)
            }
        },
        [addLog, spectateGame, handleAuthExpired],
    )

    useLayoutEffect(() => {
        scanForGamesRef.current = scanForGames
    }, [scanForGames])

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
                    .catch((err) => addLog(`Spectate failed: ${err}`))
            }
        })
        botRef.current = bot

        try {
            await bot.connect(config.twitch_oauth, config.twitch_channel)
        } catch (err: any) {
            if (botRef.current !== bot) return
            botRef.current = null
            addLog(`Twitch connection failed: ${err.message || err}`)
            setStatus('Connection failed')
            setRunning(false)
            void updaterRef.current?.runEnded('connect-failed')
            return
        }
        if (botRef.current !== bot) return

        scanForGames(config, token, bot).catch((err) => addLog(`Scan failed: ${err}`))
        scanIntervalRef.current = setInterval(() => {
            if (bot.getPoll().status === 'idle' && !currentGameOptionRef.current) {
                scanForGames(config, token, bot).catch((err) => addLog(`Scan failed: ${err}`))
            }
        }, 60000)
    }, [config, token, handleBotEvent, scanForGames, spectateGame, addLog, updaterRef])

    const handleStop = useCallback(async () => {
        await teardown()
        setStatus('Stopped')
        addLog('Stream manager stopped')
        // Last, so the restart cannot cut the teardown short.
        void updaterRef.current?.runEnded('stopped')
    }, [addLog, teardown, updaterRef])

    useEffect(() => {
        return () => {
            stopTimers()
            // Nothing is left to report to on unmount; disconnect() catches its own failures.
            void botRef.current?.disconnect()
        }
    }, [stopTimers])

    return { running, connected, poll, status, currentGame, handleStart, handleStop }
}
