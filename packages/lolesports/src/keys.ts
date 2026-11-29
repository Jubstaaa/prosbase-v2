import type {
    EsportsEvent,
    EsportsGameEvent,
    EsportsGameSnapshot,
    EsportsGoldPoint,
    EsportsLeagueRef,
    EsportsLeagueTournaments,
    EsportsSchedule,
} from '@prosbase/shared/esports'

import { sharedLogger } from '@prosbase/shared/logger'
import { z } from 'zod'

export const ESPORTS_KEYS = {
    catalog: 'esports:catalog',
    eventCursor: (gameId: string): string =>
        `esports:game:${gameId}:event-cursor`,
    eventGames: 'esports:event-games',
    events: (gameId: string): string => `esports:game:${gameId}:events`,
    finalSnapshot: (gameId: string): string => `esports:game:${gameId}:final`,
    liveGames: 'esports:live-games',
    liveSnapshot: (gameId: string): string => `esports:game:${gameId}:live`,
    match: (matchId: string): string => `esports:match:${matchId}`,
    schedule: 'esports:schedule',
    timeline: (gameId: string): string => `esports:game:${gameId}:timeline`,
}

export const liveGameRefSchema = z.object({
    gameId: z.string(),
    matchId: z.string(),
    teamCodes: z.record(z.string(), z.string()),
})
export type LiveGameRef = z.infer<typeof liveGameRefSchema>

const leagueRefSchema = z.object({
    image: z.string().nullable(),
    name: z.string(),
    slug: z.string(),
}) satisfies z.ZodType<EsportsLeagueRef>

const eventSchema = z.object({
    bestOf: z.number(),
    blockName: z.string().nullable(),
    league: leagueRefSchema,
    matchId: z.string(),
    startTime: z.string(),
    state: z.enum(['unstarted', 'inProgress', 'completed']),
    streams: z.array(
        z.object({
            label: z.string(),
            language: z.string(),
            languageName: z.string(),
            locale: z.string(),
            provider: z.string(),
            url: z.string(),
        })
    ),
    teams: z.array(
        z.object({
            code: z.string(),
            gameWins: z.number(),
            id: z.string().nullable(),
            image: z.string().nullable(),
            name: z.string(),
            outcome: z.enum(['win', 'loss']).nullable(),
            prosbaseSlug: z.string().nullable(),
            record: z
                .object({ losses: z.number(), wins: z.number() })
                .nullable(),
        })
    ),
}) satisfies z.ZodType<EsportsEvent>

export const scheduleSchema = z.object({
    leagues: z.array(leagueRefSchema),
    live: z.array(eventSchema),
    recent: z.array(eventSchema),
    upcoming: z.array(eventSchema),
    updatedAt: z.string(),
}) satisfies z.ZodType<EsportsSchedule>

const eventPlayerSchema = z.object({ champion: z.string(), name: z.string() })

export const gameEventSchema = z.object({
    dragon: z.string().optional(),
    gameSeconds: z.number(),
    id: z.number(),
    isFirstBlood: z.boolean().optional(),
    killers: z.array(eventPlayerSchema).optional(),
    multikill: z.number().optional(),
    side: z.enum(['blue', 'red']),
    type: z.enum([
        'kill',
        'multikill',
        'ace',
        'tower',
        'inhibitor',
        'dragon',
        'baron',
    ]),
    victims: z.array(eventPlayerSchema).optional(),
}) satisfies z.ZodType<EsportsGameEvent>

const playerLineSchema = z.object({
    assists: z.number(),
    champion: z.string(),
    cs: z.number(),
    damageShare: z.number().nullable(),
    deaths: z.number(),
    esportsPlayerId: z.string().nullable(),
    gold: z.number(),
    hp: z.number(),
    items: z.array(z.number()),
    killParticipation: z.number().nullable(),
    kills: z.number(),
    level: z.number(),
    maxHp: z.number(),
    name: z.string(),
    participantId: z.number(),
    photo: z.string().nullable(),
    prosbaseSlug: z.string().nullable(),
    role: z.string(),
    summonerName: z.string(),
    wardsPlaced: z.number().nullable(),
})

const sideSchema = z.object({
    barons: z.number(),
    dragons: z.array(z.string()),
    gold: z.number(),
    inhibitors: z.number(),
    kills: z.number(),
    players: z.array(playerLineSchema),
    teamId: z.string(),
    towers: z.number(),
})

export const gameSnapshotSchema = z.object({
    blue: sideSchema,
    blueWinProbability: z.number().nullable().optional(),
    frameState: z.enum(['in_game', 'paused', 'finished']).nullable(),
    frameTime: z.string().nullable(),
    hasStats: z.boolean(),
    patch: z.string().nullable(),
    red: sideSchema,
}) satisfies z.ZodType<EsportsGameSnapshot>

const minuteStatsSchema = z.object({
    dragons: z.number(),
    kills: z.number(),
    towers: z.number(),
})

const goldPointSchema = z.object({
    blue: z.number(),
    blueWinProbability: z.number().optional(),
    minute: z.number(),
    red: z.number(),
    stats: z
        .object({ blue: minuteStatsSchema, red: minuteStatsSchema })
        .optional(),
}) satisfies z.ZodType<EsportsGoldPoint>

export const goldTimelineSchema = z.object({
    complete: z.boolean(),
    points: z.array(goldPointSchema),
})
export type GoldTimeline = z.infer<typeof goldTimelineSchema>

export const leagueTournamentsSchema = z.object({
    league: leagueRefSchema,
    prosbaseSlugs: z.array(z.string()),
    tournaments: z.array(
        z.object({
            endDate: z.string(),
            id: z.string(),
            label: z.string(),
            slug: z.string(),
            startDate: z.string(),
        })
    ),
}) satisfies z.ZodType<EsportsLeagueTournaments>

export interface JsonStore {
    get: (key: string) => Promise<null | string>
    set: (
        key: string,
        value: string,
        mode: 'EX',
        seconds: number
    ) => Promise<unknown>
}

export type StoredJson<T> =
    { data: T; status: 'ok' } | { status: 'invalid' } | { status: 'missing' }

export async function readStoredJson<T>(
    store: JsonStore,
    key: string,
    schema: z.ZodType<T>
): Promise<StoredJson<T>> {
    const raw = await store.get(key)
    if (!raw) return { status: 'missing' }
    let json: unknown
    try {
        json = JSON.parse(raw)
    } catch (error) {
        sharedLogger('lolesports').warn(
            { err: error, key },
            `${key} is not JSON`
        )
        return { status: 'invalid' }
    }
    const result = schema.safeParse(json)
    if (result.success) return { data: result.data, status: 'ok' }
    sharedLogger('lolesports').warn(
        { issue: z.prettifyError(result.error), key },
        `${key} does not match its schema`
    )
    return { status: 'invalid' }
}

export async function readValidJson<T>(
    store: JsonStore,
    key: string,
    schema: z.ZodType<T>
): Promise<null | T> {
    const stored = await readStoredJson(store, key, schema)
    return stored.status === 'ok' ? stored.data : null
}

export async function writeJson(
    store: JsonStore,
    key: string,
    value: unknown,
    ttlSeconds: number
): Promise<void> {
    await store.set(key, JSON.stringify(value), 'EX', ttlSeconds)
}
