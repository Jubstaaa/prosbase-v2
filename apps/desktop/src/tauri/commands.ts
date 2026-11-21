import { invoke, type InvokeArgs } from '@tauri-apps/api/core'
import { listen, type UnlistenFn } from '@tauri-apps/api/event'
import { z } from 'zod'
import type { OverlayPoll, OverlayState } from '@prosbase/shared'

// The Rust commands in src-tauri/src. Every result is parsed here, so a backend that answers
// with another shape fails at the call instead of somewhere in the UI. The schemas are strict:
// a field this side does not know is a contract change, not something to ignore. The JSON
// fixtures next to this file pin both sides to the same shapes (contract.test.ts and
// src-tauri/src/contract_tests.rs).

const settingsSchema = z.strictObject({
    twitch_channel: z.string(),
    twitch_oauth: z.string(),
    twitch_client_id: z.string(),
})

// Settings in config.rs. The admin token is not part of it: it stays in the backend, and the
// front end only learns whether a login is kept.
export type Settings = z.infer<typeof settingsSchema>

// get_config, save_config, admin_login and logout report credential store problems as
// warnings, because the settings they return or saved are still usable.
export const warningsSchema = z.array(z.string())

export const loadedConfigSchema = z.strictObject({
    settings: settingsSchema,
    authenticated: z.boolean(),
    warnings: warningsSchema,
})

export const gameStatusSchema = z.strictObject({
    active: z.boolean(),
    gameLength: z.number().int().nullable(),
})

// LiveGameData in api.rs: only what the front end reads of /api/live/check, every field
// optional there. Null is a player who is not in a game.
export const liveGameSchema = z
    .strictObject({
        gameId: z.number().int().nullable(),
        platformId: z.string().nullable(),
        observers: z.strictObject({ encryptionKey: z.string() }).nullable(),
        participants: z
            .array(z.strictObject({ player: z.strictObject({ rosterName: z.string().nullable(), slug: z.string() }).nullable() }))
            .nullable(),
    })
    .nullable()

export type LiveGame = NonNullable<z.infer<typeof liveGameSchema>>

const proPlayerSchema = z.strictObject({
    rosterName: z.string().nullable(),
    slug: z.string(),
    role: z.string().nullable(),
    photo: z.string().nullable(),
    nationalities: z.array(z.string()),
    championId: z.number().int(),
    teamId: z.number().int().optional(),
    gameName: z.string(),
    tagLine: z.string(),
    rank: z.string().nullable(),
    leaguePoints: z.number().int().nullable(),
})

// ActiveGame in overlay.rs: the shared OverlayActiveGame, with the region /api/live/active
// always sets.
const activeGameSchema = z.strictObject({
    gameId: z.number().int(),
    platformId: z.string(),
    gameLength: z.number().int(),
    gameStartTime: z.number().int().optional(),
    region: z.string(),
    proPlayers: z.array(proPlayerSchema),
})

export const activeGamesSchema = z.array(activeGameSchema)

export type ActiveGame = z.infer<typeof activeGameSchema>

// What set_overlay_state takes: the shared overlay state, with the active games exactly as
// fetch_active_games returned them.
export type DesktopOverlayState = Exclude<OverlayState, { mode: 'poll' }> | { mode: 'poll'; poll: OverlayPoll; activeGames?: ActiveGame[] }

// CommandError in error.rs.
export const commandErrorSchema = z.strictObject({
    kind: z.enum(['unauthorized', 'http', 'network', 'invalid', 'platform']),
    message: z.string(),
})

export type CommandError = z.infer<typeof commandErrorSchema>

interface GameTarget {
    region: string
    gameName: string
    tagLine: string
}

// A ZodError's message is its issues as JSON; the user sees this one instead.
async function query<T>(schema: z.ZodType<T>, command: string, args?: InvokeArgs): Promise<T> {
    const result = schema.safeParse(await invoke(command, args))
    if (!result.success)
        throw new Error(`${command} returned an unexpected shape: ${z.prettifyError(result.error)}`, { cause: result.error })
    return result.data
}

// Commands that answer with nothing.
async function run(command: string, args?: InvokeArgs): Promise<void> {
    await invoke(command, args)
}

export const commands = {
    getConfig: () => query(loadedConfigSchema, 'get_config'),
    saveConfig: (settings: Settings) => query(warningsSchema, 'save_config', { settings }),
    adminLogin: (password: string, code: string | null) => query(warningsSchema, 'admin_login', { request: { password, code } }),
    logout: () => query(warningsSchema, 'logout'),
    fetchActiveGames: () => query(activeGamesSchema, 'fetch_active_games'),
    fetchLiveGame: ({ region, gameName, tagLine }: GameTarget) =>
        query(liveGameSchema, 'fetch_live_game', { request: { region, gameName, tagLine } }),
    checkGameStatus: ({ region, gameName, tagLine }: GameTarget) =>
        query(gameStatusSchema, 'check_game_status', { request: { region, gameName, tagLine } }),
    setOverlayState: (state: DesktopOverlayState) => run('set_overlay_state', { state }),
    launchSpectator: (platformId: string, encryptionKey: string, gameId: number) =>
        run('launch_spectator', { request: { platformId, encryptionKey, gameId } }),
    killLeague: () => run('kill_league'),
    toggleScoreboard: () => run('toggle_scoreboard'),
    updateTwitchTitle: (request: { clientId: string; channel: string; title: string }) => run('update_twitch_title', { request }),
}

// SPECTATOR_EXITED_EVENT in spectator.rs: the game the app launched failed soon after starting.
export function onSpectatorExited(handler: (message: string) => void): Promise<UnlistenFn> {
    return listen('spectator-exited', (event) => handler(z.string().parse(event.payload)))
}

export function isCommandError(err: unknown): err is CommandError {
    return commandErrorSchema.safeParse(err).success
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
