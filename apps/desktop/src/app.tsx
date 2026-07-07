import { useCallback, useEffect, useRef, useState } from 'react'
import { invoke } from '@tauri-apps/api/core'
import { SITE_URL } from '@prosbase/ui'
import { TwitchStreamBot } from './lib/twitch-bot.ts'
import { Login } from './components/login.tsx'
import { Settings } from './components/settings.tsx'
import { Dashboard } from './components/dashboard.tsx'

import type { AppConfig } from './lib/tauri.ts'
import type { PollState, PollOption, BotEvent } from './lib/twitch-bot.ts'

type View = 'dashboard' | 'settings'

export function App() {
    const [config, setConfig] = useState<AppConfig | null>(null)
    const [token, setToken] = useState<string | null>(null)
    const [view, setView] = useState<View>('dashboard')
    const [running, setRunning] = useState(false)
    const [connected, setConnected] = useState(false)
    const [poll, setPoll] = useState<PollState | null>(null)
    const [status, setStatus] = useState('Idle')
    const [logs, setLogs] = useState<string[]>([])
    const [currentGame, setCurrentGame] = useState<string | null>(null)
    const botRef = useRef<TwitchStreamBot | null>(null)
    const scanIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null)
    const gameMonitorRef = useRef<ReturnType<typeof setInterval> | null>(null)
    const scoreboardCycleRef = useRef<ReturnType<typeof setInterval> | null>(null)
    const lastSpectatedRef = useRef<string | null>(null)
    const currentGameOptionRef = useRef<PollOption | null>(null)
    const activeGamesRef = useRef<any[]>([])

    const addLog = useCallback((msg: string) => {
        const time = new Date().toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit', second: '2-digit' })
        setLogs((prev) => [`[${time}] ${msg}`, ...prev].slice(0, 200))
    }, [])

    const syncOverlay = useCallback((data: Record<string, any>) => {
        if (!config || !token) return
        invoke('set_overlay_state', { apiUrl: config.api_url, token, state: data }).catch(() => {})
    }, [config, token])

    useEffect(() => {
        invoke<AppConfig>('get_config').then((cfg) => {
            setConfig(cfg)
            if (cfg.auth_token) setToken(cfg.auth_token)
        })
    }, [])

    const handleLogin = useCallback(async (password: string) => {
        if (!config) return
        try {
            const t = await invoke<string>('admin_login', { apiUrl: config.api_url, password })
            setToken(t)
            const updatedConfig = { ...config, auth_token: t }
            await invoke('save_config', { config: updatedConfig })
            setConfig(updatedConfig)
            addLog('Authenticated')
        } catch (err: any) {
            throw new Error(err.message || err)
        }
    }, [config, addLog])

    const handleSaveConfig = useCallback(async (newConfig: AppConfig) => {
        await invoke('save_config', { config: newConfig })
        setConfig(newConfig)
        setView('dashboard')
        addLog('Config saved')
    }, [addLog])

    const handleBotEvent = useCallback((event: BotEvent) => {
        switch (event.type) {
            case 'connected':
                setConnected(true)
                addLog(`Twitch connected: ${event.channel}`)
                break
            case 'disconnected':
                setConnected(false)
                addLog(`Twitch disconnected: ${event.reason}`)
                break
            case 'vote':
                addLog(`${event.username} voted #${event.optionIndex}`)
                break
            case 'poll-update':
                setPoll(event.poll)
                if (event.poll.status === 'active') {
                    syncOverlay({ mode: 'poll', poll: event.poll, activeGames: activeGamesRef.current })
                }
                break
            case 'poll-ended':
                setPoll(event.poll)
                syncOverlay({ mode: 'poll', poll: event.poll, activeGames: activeGamesRef.current })
                break
            case 'log':
                addLog(event.message)
                break
        }
    }, [addLog, syncOverlay])

    const stopGameMonitor = useCallback(() => {
        if (gameMonitorRef.current) {
            clearInterval(gameMonitorRef.current)
            gameMonitorRef.current = null
        }
        if (scoreboardCycleRef.current) {
            clearInterval(scoreboardCycleRef.current)
            scoreboardCycleRef.current = null
        }
    }, [])

    const startGameMonitor = useCallback((option: PollOption, cfg: AppConfig, authToken: string, bot: TwitchStreamBot) => {
        stopGameMonitor()
        currentGameOptionRef.current = option

        gameMonitorRef.current = setInterval(async () => {
            try {
                const status = await invoke<{ active: boolean; game_length: number | null }>('check_game_status', {
                    apiUrl: cfg.api_url,
                    token: authToken,
                    region: option.region,
                    gameName: option.gameName,
                    tagLine: option.tagLine,
                })

                if (status.active) {
                    syncOverlay({
                        mode: 'spectating',
                        gameName: option.gameName,
                        tagLine: option.tagLine,
                        region: option.region,
                        apiUrl: cfg.api_url,
                    })
                } else {
                    addLog('Game ended — waiting 3 minutes for spectator delay...')
                    stopGameMonitor()

                    await new Promise((r) => setTimeout(r, 180000))

                    addLog('Spectator delay over — scanning for new games...')
                    currentGameOptionRef.current = null
                    lastSpectatedRef.current = null

                    bot.resetPoll()
                    scanForGames(cfg, authToken, bot)
                }
            } catch {
                // ignore check errors
            }
        }, 30000)

        scoreboardCycleRef.current = setInterval(() => {
            invoke('toggle_scoreboard').catch(() => {})
        }, 15000)

        addLog('Game monitor started (checking every 30s)')
        addLog('Scoreboard auto-toggle started (X every 15s)')
    }, [stopGameMonitor, addLog, syncOverlay])

    const spectateGame = useCallback(async (option: PollOption, cfg: AppConfig, authToken: string, bot: TwitchStreamBot) => {
        const gameKey = `${option.region}:${option.gameName}:${option.tagLine}`
        if (lastSpectatedRef.current === gameKey) return
        lastSpectatedRef.current = gameKey

        setStatus('Fetching game data...')
        addLog(`Fetching live game: ${option.label}`)

        try {
            const game = await invoke<any>('fetch_live_game', {
                apiUrl: cfg.api_url,
                region: option.region,
                gameName: option.gameName,
                tagLine: option.tagLine,
            })

            if (!game?.gameId || !game?.observers?.encryptionKey || !game?.platformId) {
                addLog('Game not found or ended')
                setStatus('Game not found')
                lastSpectatedRef.current = null
                return
            }

            addLog('Killing existing LoL...')
            await invoke('kill_league').catch(() => {})
            await new Promise((r) => setTimeout(r, 2000))

            addLog(`Launching spectator: ${game.platformId} game ${game.gameId}`)
            const result = await invoke<string>('launch_spectator', {
                platformId: game.platformId,
                encryptionKey: game.observers.encryptionKey,
                gameId: game.gameId,
            })

            const allProPlayers = (game.participants || [])
                .filter((p: any) => p.player)
                .map((p: any) => ({
                    name: p.player.rosterName || p.player.name,
                    slug: p.player.slug,
                }))
            const allNames = allProPlayers.map((p: any) => p.name)
            const allSlugs = allProPlayers.map((p: any) => p.slug)

            setCurrentGame(allNames.length > 0 ? `${game.platformId} — ${allNames.join(', ')}` : option.label)
            setStatus('Spectating')
            addLog(result)

            syncOverlay({
                mode: 'spectating',
                gameName: option.gameName,
                tagLine: option.tagLine,
                region: option.region,
                apiUrl: cfg.api_url,
            })

            startGameMonitor(option, cfg, authToken, bot)

            if (cfg.twitch_client_id && cfg.twitch_oauth) {
                const title = `SoloQ: ${allNames.join(', ')}`
                invoke('update_twitch_title', {
                    clientId: cfg.twitch_client_id,
                    oauthToken: cfg.twitch_oauth,
                    channel: cfg.twitch_channel,
                    title,
                }).then(() => addLog(`Title updated: ${title}`))
                    .catch((err: any) => addLog(`Title update failed: ${err}`))
            }

            if (allSlugs.length > 0 && botRef.current) {
                const links = allSlugs.map((s: string) => `${SITE_URL}/player/${s}`).join(', ')
                botRef.current.say(`Watch The Legends: ${links}`)
            }
        } catch (err: any) {
            addLog(`Spectate failed: ${err.message || err}`)
            setStatus('Spectate failed')
            lastSpectatedRef.current = null
        }
    }, [addLog, startGameMonitor, syncOverlay])

    const scanForGames = useCallback(async (cfg: AppConfig, authToken: string, bot: TwitchStreamBot) => {
        if (bot.getPoll().status === 'active') return

        setStatus('Scanning for pro games...')

        try {
            const games = await invoke<any[]>('fetch_active_games', { apiUrl: cfg.api_url, token: authToken })

            if (games.length === 0) {
                setStatus('No active pro games found')
                return
            }

            addLog(`Found ${games.length} active pro game(s)`)
            activeGamesRef.current = games

            const options: PollOption[] = games.slice(0, 4).map((game, i) => {
                const playerNames = game.proPlayers.map((p: any) => p.rosterName)
                const playerSlugs = game.proPlayers.map((p: any) => p.slug)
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

            if (options.length < 2) {
                setStatus(`Only ${options.length} game found`)
                if (options.length === 1 && true) {
                    addLog('Only 1 game — auto-spectating')
                    await spectateGame(options[0], cfg, authToken, bot)
                }
                return
            }

            addLog(`Starting poll with ${options.length} games`)
            bot.startPoll(options, 45)
        } catch (err: any) {
            const errStr = typeof err === 'string' ? err : err.message || ''
            if (errStr.includes('401') || errStr.includes('Unauthorized')) {
                addLog('Auth expired')
                setRunning(false)
                setConnected(false)
                stopGameMonitor()
                if (scanIntervalRef.current) {
                    clearInterval(scanIntervalRef.current)
                    scanIntervalRef.current = null
                }
                if (botRef.current) {
                    botRef.current.disconnect()
                    botRef.current = null
                }
                setToken(null)
                if (config) {
                    const cleared = { ...config, auth_token: '' }
                    invoke('save_config', { config: cleared })
                    setConfig(cleared)
                }
                return
            }
            addLog(`Scan failed: ${errStr}`)
        }
    }, [addLog, spectateGame, stopGameMonitor])

    const handleStart = useCallback(async () => {
        if (!config || !token) return

        if (!config.twitch_oauth) {
            addLog('ERROR: No Twitch OAuth token configured')
            setStatus('Missing OAuth token — check Settings')
            return
        }

        setRunning(true)
        setStatus('Connecting to Twitch...')
        addLog('Starting stream manager...')
        lastSpectatedRef.current = null

        const bot = new TwitchStreamBot(handleBotEvent)
        botRef.current = bot

        try {
            await bot.connect(config.twitch_oauth, config.twitch_channel)
        } catch (err: any) {
            addLog(`Twitch connection failed: ${err.message || err}`)
            setStatus('Connection failed')
            setRunning(false)
            return
        }

        scanForGames(config, token, bot)
        scanIntervalRef.current = setInterval(() => {
            const currentPoll = bot.getPoll()
            if (currentPoll.status === 'ended' && currentPoll.winner && true) {
                const winner = currentPoll.options.find((o) => o.index === currentPoll.winner)
                if (winner) {
                    spectateGame(winner, config, token, bot).then(() => {
                        setTimeout(() => bot.resetPoll(), 10000)
                    })
                }
            } else if (currentPoll.status === 'idle' && !currentGameOptionRef.current) {
                scanForGames(config, token, bot)
            }
        }, 60000)
    }, [config, token, handleBotEvent, scanForGames, spectateGame, addLog])

    const handleStop = useCallback(async () => {
        setRunning(false)
        setConnected(false)
        stopGameMonitor()
        if (scanIntervalRef.current) {
            clearInterval(scanIntervalRef.current)
            scanIntervalRef.current = null
        }
        if (botRef.current) {
            await botRef.current.disconnect()
            botRef.current = null
        }
        setStatus('Stopped')
        setCurrentGame(null)
        setPoll(null)
        lastSpectatedRef.current = null
        syncOverlay({ mode: 'idle' })
        currentGameOptionRef.current = null
        addLog('Stream manager stopped')
    }, [addLog, stopGameMonitor, syncOverlay])

    useEffect(() => {
        return () => {
            if (scanIntervalRef.current) clearInterval(scanIntervalRef.current)
            if (gameMonitorRef.current) clearInterval(gameMonitorRef.current)
            if (scoreboardCycleRef.current) clearInterval(scoreboardCycleRef.current)
            botRef.current?.disconnect()
        }
    }, [])

    if (!config) {
        return (
            <div className="flex items-center justify-center h-screen bg-main">
                <div className="w-5 h-5 border-2 border-brand-500 border-t-transparent rounded-full animate-spin" />
            </div>
        )
    }

    if (!token) {
        return <Login apiUrl={config.api_url} onLogin={handleLogin} />
    }

    return (
        <div className="min-h-screen flex flex-col bg-main">
            <header className="flex items-center justify-between px-6 py-3.5 border-b border-white/[0.04] bg-pb-graydark">
                <div className="flex items-center gap-4">
                    <span className="text-lg font-black text-white tracking-wider">
                        PROS<span className="text-brand-500">BASE</span>
                    </span>
                    <div className="h-4 w-px bg-white/10" />
                    <span className="text-[10px] font-black text-white/20 uppercase tracking-[0.2em]">Stream Manager</span>
                </div>
                <div className="flex items-center gap-2.5">
                    {connected && (
                        <div className="flex items-center gap-1.5 px-2.5 py-1 bg-pb-green/10 border border-pb-green/20 rounded-lg">
                            <div className="w-1.5 h-1.5 rounded-full bg-pb-green animate-pulse" />
                            <span className="text-[9px] font-black text-pb-green uppercase tracking-wider">Connected</span>
                        </div>
                    )}
                    <button
                        onClick={() => setView(view === 'settings' ? 'dashboard' : 'settings')}
                        className="px-3.5 py-1.5 text-[10px] font-black text-white/40 hover:text-white uppercase tracking-wider bg-white/[0.03] hover:bg-white/[0.06] border border-white/[0.04] rounded-lg transition-all"
                    >
                        {view === 'settings' ? 'Dashboard' : 'Settings'}
                    </button>
                </div>
            </header>
            <main className="flex-1 overflow-auto">
                {view === 'settings' ? (
                    <Settings config={config} onSave={handleSaveConfig} />
                ) : (
                    <Dashboard
                        running={running}
                        status={status}
                        poll={poll}
                        currentGame={currentGame}
                        logs={logs}
                        onStart={handleStart}
                        onStop={handleStop}
                    />
                )}
            </main>
        </div>
    )
}

