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

interface LaunchableGame {
    encryptionKey: string
    gameId: number
    participants: LiveGame['participants']
    platformId: string
}

type LiveGame = NonNullable<Awaited<ReturnType<typeof commands.fetchLiveGame>>>

interface RunRefs {
    activeGamesRef: RefObject<ActiveGame[]>
    botRef: RefObject<null | TwitchStreamBot>
    currentGameOptionRef: RefObject<null | PollOption>
    lastSpectatedRef: RefObject<null | string>
}

type ScanForGames = (settings: Settings, bot: TwitchStreamBot) => Promise<void>

type SpectateDeps = Omit<GameScanOptions, 'activeGamesRef'> & {
    rescan: (settings: Settings, bot: TwitchStreamBot) => Promise<void> | void
}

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
        (option: PollOption, settings: Settings, bot: TwitchStreamBot) =>
            spectate(option, settings, bot, {
                addLog,
                botRef,
                currentGameOptionRef,
                lastSpectatedRef,
                monitor,
                onAuthExpired,
                rescan: (nextSettings, nextBot) =>
                    scanForGamesRef.current?.(nextSettings, nextBot),
                setCurrentGame,
                setStatus,
                syncOverlay,
            }),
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

async function fetchLaunchableGame(
    option: PollOption,
    bot: TwitchStreamBot,
    deps: SpectateDeps
): Promise<LaunchableGame | null> {
    const { addLog, botRef, lastSpectatedRef, setStatus } = deps
    const game = await commands.fetchLiveGame(option)
    if (botRef.current !== bot) return null

    const encryptionKey = game?.observers?.encryptionKey
    if (!game?.gameId || !encryptionKey || !game.platformId) {
        addLog('Game not found or ended')
        setStatus('Game not found')
        lastSpectatedRef.current = null
        return null
    }
    return {
        encryptionKey,
        gameId: game.gameId,
        participants: game.participants,
        platformId: game.platformId,
    }
}

async function launchSpectator(
    game: LaunchableGame,
    bot: TwitchStreamBot,
    deps: SpectateDeps
): Promise<boolean> {
    const { addLog, botRef, lastSpectatedRef, setStatus } = deps
    addLog('Killing existing LoL...')

    try {
        await commands.killLeague()
    } catch (err) {
        if (botRef.current !== bot) return false

        addLog(`Could not close League of Legends: ${errorMessage(err)}`)
        setStatus('Spectate failed')
        lastSpectatedRef.current = null
        return false
    }
    if (botRef.current !== bot) return false

    addLog(`Launching spectator: ${game.platformId} game ${game.gameId}`)
    await commands.launchSpectator(
        game.platformId,
        game.encryptionKey,
        game.gameId
    )
    return botRef.current === bot
}

async function spectate(
    option: PollOption,
    settings: Settings,
    bot: TwitchStreamBot,
    deps: SpectateDeps
) {
    const { addLog, botRef, lastSpectatedRef, setCurrentGame, setStatus } = deps
    const gameKey = `${option.region}:${option.gameName}:${option.tagLine}`
    if (lastSpectatedRef.current === gameKey) return
    lastSpectatedRef.current = gameKey

    setStatus('Fetching game data...')
    addLog(`Fetching live game: ${option.label}`)

    try {
        const game = await fetchLaunchableGame(option, bot, deps)
        if (!game || !(await launchSpectator(game, bot, deps))) return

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

        deps.syncOverlay(spectatingOverlay(option))
        startMonitor(option, settings, bot, deps)

        updateStreamTitle(
            settings,
            `SoloQ: ${allNames.length > 0 ? allNames.join(', ') : option.label}`,
            addLog
        )

        if (allSlugs.length > 0) {
            const links = allSlugs
                .map(slug => `${DEFAULT_SITE_URL}/player/${slug}`)
                .join(', ')

            void bot.say(`Watch The Legends: ${links}`)
        }
    } catch (err) {
        if (botRef.current !== bot) return
        addLog(`Spectate failed: ${errorMessage(err)}`)
        setStatus('Spectate failed')
        lastSpectatedRef.current = null
    }
}

function spectatingOverlay(option: PollOption): DesktopOverlayState {
    return {
        gameName: option.gameName,
        mode: 'spectating',
        region: option.region,
        tagLine: option.tagLine,
    }
}

function startMonitor(
    option: PollOption,
    settings: Settings,
    bot: TwitchStreamBot,
    deps: SpectateDeps
) {
    const { addLog, currentGameOptionRef, lastSpectatedRef, syncOverlay } = deps
    currentGameOptionRef.current = option
    deps.monitor.start({
        game: option,
        log: addLog,
        onAuthExpired: deps.onAuthExpired,
        onSpectatorDelayOver: () => {
            currentGameOptionRef.current = null
            lastSpectatedRef.current = null

            bot.resetPoll()
            Promise.resolve(deps.rescan(settings, bot)).catch(
                (err: unknown) => {
                    addLog(`Scan failed: ${errorMessage(err)}`)
                }
            )
        },
        onStillLive: () => {
            syncOverlay(spectatingOverlay(option))
        },
    })
}

function updateStreamTitle(
    settings: Settings,
    title: string,
    addLog: (msg: string) => void
) {
    if (!settings.twitch_client_id || !settings.twitch_oauth) return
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
