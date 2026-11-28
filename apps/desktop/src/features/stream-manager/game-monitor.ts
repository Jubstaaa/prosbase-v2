import type { commands } from '../../tauri/commands.ts'

import { errorMessage, isAuthError } from '../../tauri/commands.ts'
import { createFailureStreak } from './failure-streak.ts'

export interface GameWatch {
    game: WatchedGame
    log: (message: string) => void
    onAuthExpired: () => Promise<void>
    onSpectatorDelayOver: () => void
    onStillLive: () => void
}

export type MonitorCommands = Pick<
    typeof commands,
    'checkGameStatus' | 'toggleScoreboard'
>

interface WatchedGame {
    gameName: string
    region: string
    tagLine: string
}

export const GAME_STATUS_INTERVAL_MS = 30_000
export const SCOREBOARD_TOGGLE_INTERVAL_MS = 15_000

export const SPECTATOR_DELAY_MS = 180_000

export class GameMonitor {
    private scoreboardTimer: null | ReturnType<typeof setInterval> = null
    private spectatorDelayTimer: null | ReturnType<typeof setTimeout> = null
    private statusTimer: null | ReturnType<typeof setInterval> = null

    constructor(private readonly commands: MonitorCommands) {}

    start(watch: GameWatch): void {
        this.stop()
        const { game, log } = watch

        let statusCheckFailing = false
        const checkStatus = async (
            statusTimer: ReturnType<typeof setInterval>
        ) => {
            try {
                const status = await this.commands.checkGameStatus(game)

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

                if (!statusCheckFailing)
                    log(
                        `Game status check failed, still spectating: ${errorMessage(err)}`
                    )
                statusCheckFailing = true
            }
        }
        const statusTimer = setInterval(() => {
            checkStatus(statusTimer).catch((err: unknown) => {
                log(`Game status check failed: ${errorMessage(err)}`)
            })
        }, GAME_STATUS_INTERVAL_MS)
        this.statusTimer = statusTimer

        const toggleFailures = createFailureStreak(
            log,
            'Scoreboard toggle skipped'
        )
        this.scoreboardTimer = setInterval(() => {
            this.commands
                .toggleScoreboard()
                .then(toggleFailures.succeeded, toggleFailures.failed)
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
