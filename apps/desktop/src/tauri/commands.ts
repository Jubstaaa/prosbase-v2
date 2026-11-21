import type { OverlayActiveGame } from '@prosbase/shared'

// Settings in src-tauri/src/config.rs. The admin token is not part of it: it stays in the
// backend, and the front end only learns whether a login is kept.
export interface Settings {
    twitch_channel: string
    twitch_oauth: string
    twitch_client_id: string
}

// get_config and save_config report credential store problems as warnings, because the
// settings they return or saved are still usable.
export interface LoadedConfig {
    settings: Settings
    authenticated: boolean
    warnings: string[]
}

// fetch_live_game: LiveGameData in src-tauri, whose fields are all optional there, with the
// participants passed through from the API's /api/live/check.
export interface LiveGame {
    gameId: number | null
    platformId: string | null
    observers: { encryptionKey: string } | null
    participants: Array<{ player: { rosterName: string | null; slug: string } | null }> | null
}

// fetch_active_games: passed through from the API's /api/live/active, which always sets the region.
export interface ActiveGame extends OverlayActiveGame {
    region: string
}

export const EMPTY_SETTINGS: Settings = {
    twitch_channel: '',
    twitch_oauth: '',
    twitch_client_id: '',
}

// CommandError in src-tauri/src/error.rs.
const COMMAND_ERROR_KINDS = ['unauthorized', 'http', 'network', 'invalid', 'platform'] as const

type CommandErrorKind = (typeof COMMAND_ERROR_KINDS)[number]

export interface CommandError {
    kind: CommandErrorKind
    message: string
}

export function isCommandError(err: unknown): err is CommandError {
    if (typeof err !== 'object' || err === null) return false
    const { kind, message } = err as Record<string, unknown>
    return COMMAND_ERROR_KINDS.some((known) => known === kind) && typeof message === 'string'
}

// Commands reject with a CommandError and code around the commands throws Errors; both are
// shown to the user the same way.
export function errorMessage(err: unknown): string {
    if (isCommandError(err)) return err.message
    if (err instanceof Error) return err.message
    return String(err)
}

export function isAuthError(err: unknown): boolean {
    return isCommandError(err) && err.kind === 'unauthorized'
}
