import { useCallback, useEffect, useRef, useState } from 'react'
import { invoke } from '@tauri-apps/api/core'
import { TwitchStreamBot } from './lib/twitch-bot.ts'
import { Settings } from './components/settings.tsx'
import { Dashboard } from './components/dashboard.tsx'

import type { AppConfig } from './lib/tauri.ts'
import type { PollState, PollOption, BotEvent } from './lib/twitch-bot.ts'

type View = 'dashboard' | 'settings'

export function App() {
    const [config, setConfig] = useState<AppConfig | null>(null)
    const [view, setView] = useState<View>('dashboard')
    const [running, setRunning] = useState(false)
    const [connected, setConnected] = useState(false)
    const [poll, setPoll] = useState<PollState | null>(null)
    const [status, setStatus] = useState('Idle')
    const [logs, setLogs] = useState<string[]>([])
    const [currentGame, setCurrentGame] = useState<string | null>(null)
    const botRef = useRef<TwitchStreamBot | null>(null)
    const scanIntervalRef = useRef<ReturnType<typeof setInterval> | null>(null)
    const lastSpectatedRef = useRef<string | null>(null)

    const addLog = useCallback((msg: string) => {
        const time = new Date().toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit', second: '2-digit' })
        setLogs((prev) => [`[${time}] ${msg}`, ...prev].slice(0, 200))
    }, [])

    useEffect(() => {
        invoke<AppConfig>('get_config').then(setConfig)
    }, [])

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
                break
            case 'poll-ended':
                setPoll(event.poll)
                break
            case 'log':
                addLog(event.message)
                break
        }
    }, [addLog])

    const spectateGame = useCallback(async (option: PollOption, cfg: AppConfig) => {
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
                addLog(`Game not found or ended — got: ${JSON.stringify(game).slice(0, 200)}`)
                setStatus('Game not found')
                return
            }

            addLog(`Killing existing LoL...`)
            await invoke('kill_league').catch(() => {})
            await new Promise((r) => setTimeout(r, 2000))

            addLog(`Launching spectator: ${game.platformId} game ${game.gameId}`)
            const result = await invoke<string>('launch_spectator', {
                lolPath: cfg.lol_path,
                platformId: game.platformId,
                encryptionKey: game.observers.encryptionKey,
                gameId: game.gameId,
            })

            setCurrentGame(option.label)
            setStatus('Spectating')
            addLog(result)

            if (cfg.twitch_broadcaster_token) {
                updateTwitchTitle(cfg, option.players).catch(() => {})
            }
        } catch (err: any) {
            addLog(`Spectate failed: ${err.message || err}`)
            setStatus('Spectate failed')
        }
    }, [addLog])

    const scanForGames = useCallback(async (cfg: AppConfig, bot: TwitchStreamBot) => {
        if (bot.getPoll().status === 'active') return

        setStatus('Scanning for pro games...')

        try {
            const res = await fetch(`${cfg.api_url}/api/live/active`)
            if (!res.ok) {
                setStatus('API error')
                return
            }
            const games: any[] = await res.json()

            if (games.length === 0) {
                setStatus('No active pro games found')
                return
            }

            addLog(`Found ${games.length} active pro game(s)`)

            const options: PollOption[] = games.slice(0, 6).map((game, i) => {
                const playerNames = game.proPlayers.map((p: any) => p.rosterName)
                const firstPro = game.proPlayers[0]
                return {
                    index: i + 1,
                    label: `${game.platformId.toUpperCase()} — ${playerNames.slice(0, 3).join(', ')}${playerNames.length > 3 ? ` +${playerNames.length - 3}` : ''}`,
                    players: playerNames,
                    region: game.region,
                    gameName: firstPro.gameName,
                    tagLine: firstPro.tagLine,
                    votes: 0,
                }
            })

            if (options.length < 2) {
                setStatus(`Only ${options.length} game found`)
                if (options.length === 1 && cfg.auto_spectate) {
                    addLog('Only 1 game — auto-spectating')
                    await spectateGame(options[0], cfg)
                }
                return
            }

            addLog(`Starting poll with ${options.length} games`)
            bot.startPoll(options, cfg.poll_duration || 45)
        } catch (err: any) {
            addLog(`Scan failed: ${err.message || err}`)
        }
    }, [addLog, spectateGame])

    const handleStart = useCallback(async () => {
        if (!config) return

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

        scanForGames(config, bot)
        scanIntervalRef.current = setInterval(() => {
            const currentPoll = bot.getPoll()
            if (currentPoll.status === 'ended' && currentPoll.winner && config.auto_spectate) {
                const winner = currentPoll.options.find((o) => o.index === currentPoll.winner)
                if (winner) {
                    spectateGame(winner, config).then(() => {
                        setTimeout(() => {
                            bot.resetPoll()
                        }, 10000)
                    })
                }
            } else if (currentPoll.status === 'idle') {
                scanForGames(config, bot)
            }
        }, config.scan_interval_ms || 60000)
    }, [config, handleBotEvent, scanForGames, spectateGame, addLog])

    const handleStop = useCallback(async () => {
        setRunning(false)
        setConnected(false)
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
        addLog('Stream manager stopped')
    }, [addLog])

    useEffect(() => {
        return () => {
            if (scanIntervalRef.current) clearInterval(scanIntervalRef.current)
            botRef.current?.disconnect()
        }
    }, [])

    if (!config) {
        return (
            <div className="flex items-center justify-center h-screen">
                <div className="w-5 h-5 border-2 border-brand-500 border-t-transparent rounded-full animate-spin" />
            </div>
        )
    }

    return (
        <div className="min-h-screen flex flex-col">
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

async function updateTwitchTitle(cfg: AppConfig, players: string[]) {
    if (!cfg.twitch_broadcaster_token || !cfg.twitch_broadcaster_id || !cfg.twitch_client_id) return

    const title = `Watching: ${players.slice(0, 4).join(', ')}`
    await fetch(`https://api.twitch.tv/helix/channels?broadcaster_id=${cfg.twitch_broadcaster_id}`, {
        method: 'PATCH',
        headers: {
            'Client-ID': cfg.twitch_client_id,
            Authorization: `Bearer ${cfg.twitch_broadcaster_token}`,
            'Content-Type': 'application/json',
        },
        body: JSON.stringify({ title }),
    })
}
