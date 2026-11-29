import { DEFAULT_SITE_URL } from '@prosbase/shared/site-url'
import { type RefObject, useCallback, useLayoutEffect, useRef } from 'react'

import type {
    ActiveGame,
    DesktopOverlayState,
    Settings,
} from '../../tauri/commands.ts'
import type { GameMonitor } from './game-monitor.ts'
import type { PollOption, TwitchStreamBot } from './twitch-bot.ts'
import type { SyncOverlay } from './use-overlay-sync.ts'

import { commands, errorMessage, isAuthError } from '../../tauri/commands.ts'
import { toPollOptions } from './poll-options.ts'

interface GameScanOptions extends RunRefs {
    addLog: (msg: string) => void
    monitor: GameMonitor
    onAuthExpired: () => Promise<void>
    setCurrentGame: (game: null | string) => void
    setStatus: (status: string) => void
    syncOverlay: SyncOverlay
}

interface RunRefs {
    activeGamesRef: RefObject<ActiveGame[]>
    botRef: RefObject<null | TwitchStreamBot>
    currentGameOptionRef: RefObject<null | PollOption>
    lastSpectatedRef: RefObject<null | string>
}

type ScanForGames = (settings: Settings, bot: TwitchStreamBot) => Promise<void>

export function useGameScan({
    activeGamesRef,
    addLog,
    botRef,
    currentGameOptionRef,
    lastSpectatedRef,
    monitor,
    onAuthExpired,
    setCurrentGame,
    setStatus,
    syncOverlay,
}: GameScanOptions) {
    const scanForGamesRef = useRef<null | ScanForGames>(null)

    const spectateGame = useCallback(
        async (
            option: PollOption,
            settings: Settings,
            bot: TwitchStreamBot
        ) => {
            const gameKey = `${option.region}:${option.gameName}:${option.tagLine}`
            if (lastSpectatedRef.current === gameKey) return
            lastSpectatedRef.current = gameKey

            setStatus('Fetching game data...')
            addLog(`Fetching live game: ${option.label}`)

            try {
                const game = await commands.fetchLiveGame(option)
                if (botRef.current !== bot) return

                if (
                    !game?.gameId ||
                    !game.observers?.encryptionKey ||
                    !game.platformId
                ) {
                    addLog('Game not found or ended')
                    setStatus('Game not found')
                    lastSpectatedRef.current = null
                    return
                }

                addLog('Killing existing LoL...')

                try {
                    await commands.killLeague()
                } catch (err) {
                    if (botRef.current !== bot) return

                    addLog(
                        `Could not close League of Legends: ${errorMessage(err)}`
                    )
                    setStatus('Spectate failed')
                    lastSpectatedRef.current = null
                    return
                }
                if (botRef.current !== bot) return

                addLog(
                    `Launching spectator: ${game.platformId} game ${game.gameId}`
                )
                await commands.launchSpectator(
                    game.platformId,
                    game.observers.encryptionKey,
                    game.gameId
                )
                if (botRef.current !== bot) return

                const allProPlayers = (game.participants ?? []).flatMap(p =>
                    p.player ? [p.player] : []
                )

                const allNames = allProPlayers.flatMap(p =>
                    p.rosterName ? [p.rosterName] : []
                )
                const allSlugs = allProPlayers.map(p => p.slug)

                setCurrentGame(
                    allNames.length > 0
                        ? `${game.platformId} — ${allNames.join(', ')}`
                        : option.label
                )
                setStatus('Spectating')
                addLog('Spectator launched')

                syncOverlay(spectatingOverlay(option))

                currentGameOptionRef.current = option
                monitor.start({
                    game: option,
                    log: addLog,
                    onAuthExpired,
                    onSpectatorDelayOver: () => {
                        currentGameOptionRef.current = null
                        lastSpectatedRef.current = null

                        bot.resetPoll()
                        scanForGamesRef
                            .current?.(settings, bot)
                            .catch((err: unknown) => {
                                addLog(`Scan failed: ${errorMessage(err)}`)
                            })
                    },
                    onStillLive: () => {
                        syncOverlay(spectatingOverlay(option))
                    },
                })

                if (settings.twitch_client_id && settings.twitch_oauth) {
                    const title = `SoloQ: ${allNames.length > 0 ? allNames.join(', ') : option.label}`
                    commands
                        .updateTwitchTitle({
                            channel: settings.twitch_channel,
                            clientId: settings.twitch_client_id,
                            title,
                        })
                        .then(() => {
                            addLog(`Title updated: ${title}`)
                        })
                        .catch((err: unknown) => {
                            addLog(`Title update failed: ${errorMessage(err)}`)
                        })
                }

                if (allSlugs.length > 0) {
                    const links = allSlugs
                        .map(s => `${DEFAULT_SITE_URL}/player/${s}`)
                        .join(', ')

                    void bot.say(`Watch The Legends: ${links}`)
                }
            } catch (err) {
                if (botRef.current !== bot) return
                addLog(`Spectate failed: ${errorMessage(err)}`)
                setStatus('Spectate failed')
                lastSpectatedRef.current = null
            }
        },
        [
            botRef,
            lastSpectatedRef,
            currentGameOptionRef,
            monitor,
            setStatus,
            setCurrentGame,
            addLog,
            syncOverlay,
            onAuthExpired,
        ]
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
        [botRef, activeGamesRef, setStatus, addLog, spectateGame, onAuthExpired]
    )

    useLayoutEffect(() => {
        scanForGamesRef.current = scanForGames
    }, [scanForGames])

    return { scanForGames, spectateGame }
}

function spectatingOverlay(option: PollOption): DesktopOverlayState {
    return {
        gameName: option.gameName,
        mode: 'spectating',
        region: option.region,
        tagLine: option.tagLine,
    }
}
