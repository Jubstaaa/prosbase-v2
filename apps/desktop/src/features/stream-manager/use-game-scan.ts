import { type RefObject, useCallback, useLayoutEffect, useRef } from 'react'
import { DEFAULT_SITE_URL } from '@prosbase/shared'
import { commands, errorMessage, isAuthError } from '../../tauri/commands.ts'
import { toPollOptions } from './poll-options.ts'
import type { GameMonitor } from './game-monitor.ts'
import type { ActiveGame, DesktopOverlayState, Settings } from '../../tauri/commands.ts'
import type { PollOption, TwitchStreamBot } from './twitch-bot.ts'
import type { SyncOverlay } from './use-overlay-sync.ts'

type ScanForGames = (settings: Settings, bot: TwitchStreamBot) => Promise<void>

// The run state lives in the stream manager, because its teardown resets it and has to exist
// before this hook can be given the auth-expiry handler that calls it.
interface RunRefs {
    botRef: RefObject<TwitchStreamBot | null>
    lastSpectatedRef: RefObject<string | null>
    currentGameOptionRef: RefObject<PollOption | null>
    activeGamesRef: RefObject<ActiveGame[]>
}

interface GameScanOptions extends RunRefs {
    monitor: GameMonitor
    setStatus: (status: string) => void
    setCurrentGame: (game: string | null) => void
    addLog: (msg: string) => void
    syncOverlay: SyncOverlay
    onAuthExpired: () => Promise<void>
}

function spectatingOverlay(option: PollOption): DesktopOverlayState {
    return { mode: 'spectating', gameName: option.gameName, tagLine: option.tagLine, region: option.region }
}

// Scanning picks a game, spectating it starts the game monitor, and the monitor scans again once
// the game is over. A run is identified by its bot: anything still awaiting compares against
// botRef to tell whether the run it belongs to was stopped in the meantime.
export function useGameScan({
    botRef,
    lastSpectatedRef,
    currentGameOptionRef,
    activeGamesRef,
    monitor,
    setStatus,
    setCurrentGame,
    addLog,
    syncOverlay,
    onAuthExpired,
}: GameScanOptions) {
    // The monitor that spectateGame starts has to call the scan, which is declared after it.
    // Through this ref the rescan after a game runs the scan of the latest render, while the
    // monitor itself keeps the callbacks it was started with.
    const scanForGamesRef = useRef<ScanForGames | null>(null)

    const spectateGame = useCallback(
        async (option: PollOption, settings: Settings, bot: TwitchStreamBot) => {
            const gameKey = `${option.region}:${option.gameName}:${option.tagLine}`
            if (lastSpectatedRef.current === gameKey) return
            lastSpectatedRef.current = gameKey

            setStatus('Fetching game data...')
            addLog(`Fetching live game: ${option.label}`)

            try {
                const game = await commands.fetchLiveGame(option)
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
                try {
                    await commands.killLeague()
                } catch (err) {
                    if (botRef.current !== bot) return
                    // Launching on top of a client that is still there is what fails to fetch
                    // the spectator data, so this game is left for the next scan.
                    addLog(`Could not close League of Legends: ${errorMessage(err)}`)
                    setStatus('Spectate failed')
                    lastSpectatedRef.current = null
                    return
                }
                if (botRef.current !== bot) return

                addLog(`Launching spectator: ${game.platformId} game ${game.gameId}`)
                await commands.launchSpectator(game.platformId, game.observers.encryptionKey, game.gameId)
                if (botRef.current !== bot) return

                const allProPlayers = (game.participants ?? []).flatMap((p) => (p.player ? [p.player] : []))
                // A pro the API knows without a roster name would show up as an empty name.
                const allNames = allProPlayers.flatMap((p) => (p.rosterName ? [p.rosterName] : []))
                const allSlugs = allProPlayers.map((p) => p.slug)

                setCurrentGame(allNames.length > 0 ? `${game.platformId} — ${allNames.join(', ')}` : option.label)
                setStatus('Spectating')
                addLog('Spectator launched')

                syncOverlay(spectatingOverlay(option))

                currentGameOptionRef.current = option
                monitor.start({
                    game: option,
                    log: addLog,
                    onStillLive: () => syncOverlay(spectatingOverlay(option)),
                    onAuthExpired,
                    onSpectatorDelayOver: () => {
                        currentGameOptionRef.current = null
                        lastSpectatedRef.current = null

                        bot.resetPoll()
                        scanForGamesRef.current?.(settings, bot).catch((err) => addLog(`Scan failed: ${errorMessage(err)}`))
                    },
                })

                if (settings.twitch_client_id && settings.twitch_oauth) {
                    const title = `SoloQ: ${allNames.length > 0 ? allNames.join(', ') : option.label}`
                    commands
                        .updateTwitchTitle({
                            clientId: settings.twitch_client_id,
                            channel: settings.twitch_channel,
                            title,
                        })
                        .then(() => addLog(`Title updated: ${title}`))
                        .catch((err) => addLog(`Title update failed: ${errorMessage(err)}`))
                }

                if (allSlugs.length > 0) {
                    const links = allSlugs.map((s) => `${DEFAULT_SITE_URL}/player/${s}`).join(', ')
                    // say() logs its own send failures, and awaiting it would hold up the
                    // poll reset that follows this call.
                    void bot.say(`Watch The Legends: ${links}`)
                }
            } catch (err) {
                if (botRef.current !== bot) return
                addLog(`Spectate failed: ${errorMessage(err)}`)
                setStatus('Spectate failed')
                lastSpectatedRef.current = null
            }
        },
        [botRef, lastSpectatedRef, currentGameOptionRef, monitor, setStatus, setCurrentGame, addLog, syncOverlay, onAuthExpired],
    )

    const scanForGames = useCallback(
        async (settings: Settings, bot: TwitchStreamBot) => {
            if (bot.getPoll().status === 'active') return

            setStatus('Scanning for pro games...')

            try {
                const games = await commands.fetchActiveGames()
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
                    const [onlyOption] = options
                    if (onlyOption) {
                        addLog('Only 1 game — auto-spectating')
                        await spectateGame(onlyOption, settings, bot)
                    }
                    return
                }

                addLog(`Starting poll with ${options.length} games`)
                bot.startPoll(options, 45)
            } catch (err) {
                if (botRef.current !== bot) return

                if (isAuthError(err)) {
                    await onAuthExpired()
                    return
                }
                addLog(`Scan failed: ${errorMessage(err)}`)
            }
        },
        [botRef, activeGamesRef, setStatus, addLog, spectateGame, onAuthExpired],
    )

    useLayoutEffect(() => {
        scanForGamesRef.current = scanForGames
    }, [scanForGames])

    return { scanForGames, spectateGame }
}
