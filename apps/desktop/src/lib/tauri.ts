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
