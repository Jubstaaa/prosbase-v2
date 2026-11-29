import type { OverlayPoll, OverlayState } from '@prosbase/shared/esports'

import { overlayProPlayerShape } from '@prosbase/shared/overlay-schema'
import { invoke, type InvokeArgs } from '@tauri-apps/api/core'
import { listen, type UnlistenFn } from '@tauri-apps/api/event'
import { z } from 'zod'

const settingsSchema = z.strictObject({
    twitch_channel: z.string(),
    twitch_client_id: z.string(),
    twitch_oauth: z.string(),
})

export type Settings = z.infer<typeof settingsSchema>

export const warningsSchema = z.array(z.string())

export const loadedConfigSchema = z.strictObject({
    authenticated: z.boolean(),
    settings: settingsSchema,
    warnings: warningsSchema,
})

export const gameStatusSchema = z.strictObject({
    active: z.boolean(),
    gameLength: z.number().int().nullable(),
})

export const liveGameSchema = z
    .strictObject({
        gameId: z.number().int().nullable(),
        observers: z.strictObject({ encryptionKey: z.string() }).nullable(),
        participants: z
            .array(
                z.strictObject({
                    player: z
                        .strictObject({
                            rosterName: z.string().nullable(),
                            slug: z.string(),
                        })
                        .nullable(),
                })
            )
            .nullable(),
        platformId: z.string().nullable(),
    })
    .nullable()

export type LiveGame = NonNullable<z.infer<typeof liveGameSchema>>

const proPlayerSchema = z.strictObject({
    ...overlayProPlayerShape,
    leaguePoints: z.number().int().nullable(),
    role: z.string().nullable(),
})

const activeGameSchema = z.strictObject({
    gameId: z.number().int(),
    gameLength: z.number().int(),
    gameStartTime: z.number().int().optional(),
    platformId: z.string(),
    proPlayers: z.array(proPlayerSchema),
    region: z.string(),
})

export const activeGamesSchema = z.array(activeGameSchema)

export type ActiveGame = z.infer<typeof activeGameSchema>

export type DesktopOverlayState =
    | Exclude<OverlayState, { mode: 'poll' }>
    | { activeGames?: ActiveGame[]; mode: 'poll'; poll: OverlayPoll }

export const commandErrorSchema = z.strictObject({
    kind: z.enum(['unauthorized', 'http', 'network', 'invalid', 'platform']),
    message: z.string(),
})

export type CommandError = z.infer<typeof commandErrorSchema>

interface GameTarget {
    gameName: string
    region: string
    tagLine: string
}

async function query<T>(
    schema: z.ZodType<T>,
    command: string,
    args?: InvokeArgs
): Promise<T> {
    const result = schema.safeParse(await invoke(command, args))
    if (!result.success)
        throw new Error(
            `${command} returned an unexpected shape: ${z.prettifyError(result.error)}`,
            { cause: result.error }
        )
    return result.data
}

async function run(command: string, args?: InvokeArgs): Promise<void> {
    await invoke(command, args)
}

export const commands = {
    adminLogin: (password: string, code: null | string) =>
        query(warningsSchema, 'admin_login', { request: { code, password } }),
    checkGameStatus: ({ gameName, region, tagLine }: GameTarget) =>
        query(gameStatusSchema, 'check_game_status', {
            request: { gameName, region, tagLine },
        }),
    fetchActiveGames: () => query(activeGamesSchema, 'fetch_active_games'),
    fetchLiveGame: ({ gameName, region, tagLine }: GameTarget) =>
        query(liveGameSchema, 'fetch_live_game', {
            request: { gameName, region, tagLine },
        }),
    getConfig: () => query(loadedConfigSchema, 'get_config'),
    killLeague: () => run('kill_league'),
    launchSpectator: (
        platformId: string,
        encryptionKey: string,
        gameId: number
    ) =>
        run('launch_spectator', {
            request: { encryptionKey, gameId, platformId },
        }),
    logout: () => query(warningsSchema, 'logout'),
    saveConfig: (settings: Settings) =>
        query(warningsSchema, 'save_config', { settings }),
    setOverlayState: (state: DesktopOverlayState) =>
        run('set_overlay_state', { state }),
    toggleScoreboard: () => run('toggle_scoreboard'),
    updateTwitchTitle: (request: {
        channel: string
        clientId: string
        title: string
    }) => run('update_twitch_title', { request }),
}

export function errorMessage(err: unknown): string {
    if (isCommandError(err)) return err.message
    if (err instanceof Error) return err.message
    return String(err)
}

export function isAuthError(err: unknown): boolean {
    return isCommandError(err) && err.kind === 'unauthorized'
}

export function isCommandError(err: unknown): err is CommandError {
    return commandErrorSchema.safeParse(err).success
}

export function onSpectatorExited(
    handler: (message: string) => void
): Promise<UnlistenFn> {
    return listen('spectator-exited', event => {
        handler(z.string().parse(event.payload))
    })
}
