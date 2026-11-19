export interface AppConfig {
    twitch_channel: string
    twitch_oauth: string
    twitch_client_id: string
    auth_token: string
}

// get_config and save_config report credential store problems as warnings, because the
// settings they return or saved are still usable.
export interface LoadedConfig {
    config: AppConfig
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

// fetch_active_games: passed through from the API's /api/live/active, only the fields read here.
export interface ActiveGame {
    platformId: string
    region: string
    proPlayers: Array<{ rosterName: string; slug: string; gameName: string; tagLine: string }>
}

export const EMPTY_CONFIG: AppConfig = {
    twitch_channel: '',
    twitch_oauth: '',
    twitch_client_id: '',
    auth_token: '',
}

// Commands reject with the message the Rust side built, which carries the HTTP status.
export function isAuthError(err: unknown): boolean {
    const message = err instanceof Error ? err.message : String(err)
    return message.includes('401') || message.includes('Unauthorized')
}
