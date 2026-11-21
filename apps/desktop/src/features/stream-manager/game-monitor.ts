import { createFailureStreak } from './failure-streak.ts'
import { errorMessage, isAuthError } from '../../tauri/commands.ts'

export type Invoke = <T>(command: string, args?: Record<string, unknown>) => Promise<T>

interface WatchedGame {
    region: string
    gameName: string
    tagLine: string
}

// Everything a watch needs from its caller is passed to start(), so a watch keeps running with
// the callbacks it was started with even after the caller has re-rendered with new ones.
export interface GameWatch {
    game: WatchedGame
    authToken: string
    log: (message: string) => void
    onStillLive: () => void
    onAuthExpired: () => Promise<void>
    onSpectatorDelayOver: () => void
}

export const GAME_STATUS_INTERVAL_MS = 30_000
export const SCOREBOARD_TOGGLE_INTERVAL_MS = 15_000
// The spectator feed runs about three minutes behind the game, so the end is still on screen.
export const SPECTATOR_DELAY_MS = 180_000

export class GameMonitor {
    private statusTimer: ReturnType<typeof setInterval> | null = null
    private scoreboardTimer: ReturnType<typeof setInterval> | null = null
    private spectatorDelayTimer: ReturnType<typeof setTimeout> | null = null

    constructor(private readonly invoke: Invoke) {}

    start(watch: GameWatch): void {
        this.stop()
        const { game, authToken, log } = watch

        let statusCheckFailing = false
        const checkStatus = async (statusTimer: ReturnType<typeof setInterval>) => {
            try {
                const status = await this.invoke<{ active: boolean; gameLength: number | null }>('check_game_status', {
                    token: authToken,
                    region: game.region,
                    gameName: game.gameName,
                    tagLine: game.tagLine,
                })

                // A check that was in flight when the watch was stopped or replaced must not act on it.
                if (this.statusTimer !== statusTimer) return

                if (status.active) {
                    watch.onStillLive()
                } else {
                    log('Game ended — waiting 3 minutes for spectator delay...')
                    this.stop()

                    this.spectatorDelayTimer = setTimeout(() => {
                        this.spectatorDelayTimer = null
                        log('Spectator delay over — scanning for new games...')
                        watch.onSpectatorDelayOver()
                    }, SPECTATOR_DELAY_MS)
                }
                statusCheckFailing = false
            } catch (err) {
                if (this.statusTimer !== statusTimer) return

                if (isAuthError(err)) {
                    await watch.onAuthExpired()
                    return
                }

                // A failed status check says nothing about the game; keep spectating.
                if (!statusCheckFailing) log(`Game status check failed, still spectating: ${errorMessage(err)}`)
                statusCheckFailing = true
            }
        }
        const statusTimer = setInterval(() => {
            checkStatus(statusTimer).catch((err) => log(`Game status check failed: ${errorMessage(err)}`))
        }, GAME_STATUS_INTERVAL_MS)
        this.statusTimer = statusTimer

        const toggleFailures = createFailureStreak(log, 'Scoreboard toggle skipped')
        this.scoreboardTimer = setInterval(() => {
            this.invoke('toggle_scoreboard').then(toggleFailures.succeeded, toggleFailures.failed)
        }, SCOREBOARD_TOGGLE_INTERVAL_MS)

        log('Game monitor started (checking every 30s)')
        log('Scoreboard auto-toggle started (X every 15s)')
    }

    stop(): void {
        if (this.statusTimer) {
            clearInterval(this.statusTimer)
            this.statusTimer = null
        }
        if (this.scoreboardTimer) {
            clearInterval(this.scoreboardTimer)
            this.scoreboardTimer = null
        }
        if (this.spectatorDelayTimer) {
            clearTimeout(this.spectatorDelayTimer)
            this.spectatorDelayTimer = null
        }
    }
}
