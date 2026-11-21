import type {
    EsportsEvent,
    EsportsGameEvent,
    EsportsGameSnapshot,
    EsportsGoldPoint,
    EsportsLeagueRef,
    EsportsLeagueTournaments,
    EsportsSchedule,
} from '@prosbase/shared'
import { sharedLogger } from '@prosbase/shared/logger'
import { z } from 'zod'

// Redis contract between the esports worker (writer) and the API (reader).
export const ESPORTS_KEYS = {
    schedule: 'esports:schedule',
    liveGames: 'esports:live-games',
    catalog: 'esports:catalog',
    liveSnapshot: (gameId: string) => `esports:game:${gameId}:live`,
    finalSnapshot: (gameId: string) => `esports:game:${gameId}:final`,
    timeline: (gameId: string) => `esports:game:${gameId}:timeline`,
    match: (matchId: string) => `esports:match:${matchId}`,
    events: (gameId: string) => `esports:game:${gameId}:events`,
    eventCursor: (gameId: string) => `esports:game:${gameId}:event-cursor`,
    eventGames: 'esports:event-games',
}

export const liveGameRefSchema = z.object({
    gameId: z.string(),
    matchId: z.string(),
    teamCodes: z.record(z.string(), z.string()),
})
export type LiveGameRef = z.infer<typeof liveGameRefSchema>

const leagueRefSchema = z.object({ slug: z.string(), name: z.string(), image: z.string().nullable() }) satisfies z.ZodType<EsportsLeagueRef>

const eventSchema = z.object({
    matchId: z.string(),
    startTime: z.string(),
    state: z.enum(['unstarted', 'inProgress', 'completed']),
    blockName: z.string().nullable(),
    league: leagueRefSchema,
    bestOf: z.number(),
    teams: z.array(
        z.object({
            id: z.string().nullable(),
            name: z.string(),
            code: z.string(),
            image: z.string().nullable(),
            prosbaseSlug: z.string().nullable(),
            gameWins: z.number(),
            outcome: z.enum(['win', 'loss']).nullable(),
            record: z.object({ wins: z.number(), losses: z.number() }).nullable(),
        }),
    ),
    streams: z.array(
        z.object({
            provider: z.string(),
            locale: z.string(),
            language: z.string(),
            languageName: z.string(),
            label: z.string(),
            url: z.string(),
        }),
    ),
}) satisfies z.ZodType<EsportsEvent>

export const scheduleSchema = z.object({
    leagues: z.array(leagueRefSchema),
    live: z.array(eventSchema),
    upcoming: z.array(eventSchema),
    recent: z.array(eventSchema),
    updatedAt: z.string(),
}) satisfies z.ZodType<EsportsSchedule>

const eventPlayerSchema = z.object({ name: z.string(), champion: z.string() })

export const gameEventSchema = z.object({
    id: z.number(),
    type: z.enum(['kill', 'multikill', 'ace', 'tower', 'inhibitor', 'dragon', 'baron']),
    side: z.enum(['blue', 'red']),
    gameSeconds: z.number(),
    killers: z.array(eventPlayerSchema).optional(),
    victims: z.array(eventPlayerSchema).optional(),
    isFirstBlood: z.boolean().optional(),
    multikill: z.number().optional(),
    dragon: z.string().optional(),
}) satisfies z.ZodType<EsportsGameEvent>

const playerLineSchema = z.object({
    participantId: z.number(),
    esportsPlayerId: z.string().nullable(),
    summonerName: z.string(),
    name: z.string(),
    champion: z.string(),
    role: z.string(),
    level: z.number(),
    kills: z.number(),
    deaths: z.number(),
    assists: z.number(),
    cs: z.number(),
    gold: z.number(),
    hp: z.number(),
    maxHp: z.number(),
    items: z.array(z.number()),
    killParticipation: z.number().nullable(),
    damageShare: z.number().nullable(),
    wardsPlaced: z.number().nullable(),
    prosbaseSlug: z.string().nullable(),
    photo: z.string().nullable(),
})

const sideSchema = z.object({
    teamId: z.string(),
    gold: z.number(),
    kills: z.number(),
    towers: z.number(),
    inhibitors: z.number(),
    barons: z.number(),
    dragons: z.array(z.string()),
    players: z.array(playerLineSchema),
})

export const gameSnapshotSchema = z.object({
    hasStats: z.boolean(),
    frameState: z.enum(['in_game', 'paused', 'finished']).nullable(),
    frameTime: z.string().nullable(),
    patch: z.string().nullable(),
    blueWinProbability: z.number().nullable().optional(),
    blue: sideSchema,
    red: sideSchema,
}) satisfies z.ZodType<EsportsGameSnapshot>

const minuteStatsSchema = z.object({ kills: z.number(), towers: z.number(), dragons: z.number() })

const goldPointSchema = z.object({
    minute: z.number(),
    blue: z.number(),
    red: z.number(),
    blueWinProbability: z.number().optional(),
    stats: z.object({ blue: minuteStatsSchema, red: minuteStatsSchema }).optional(),
}) satisfies z.ZodType<EsportsGoldPoint>

export const goldTimelineSchema = z.object({ points: z.array(goldPointSchema), complete: z.boolean() })
export type GoldTimeline = z.infer<typeof goldTimelineSchema>

export const leagueTournamentsSchema = z.object({
    league: leagueRefSchema,
    prosbaseSlugs: z.array(z.string()),
    tournaments: z.array(z.object({ id: z.string(), slug: z.string(), label: z.string(), startDate: z.string(), endDate: z.string() })),
}) satisfies z.ZodType<EsportsLeagueTournaments>

// The slice of an ioredis client both processes use, so this package stays free of a
// Redis dependency.
export interface JsonStore {
    get: (key: string) => Promise<string | null>
    set: (key: string, value: string, mode: 'EX', seconds: number) => Promise<unknown>
}

export type StoredJson<T> = { status: 'ok'; data: T } | { status: 'missing' } | { status: 'invalid' }

// For a reader that appends to the stored value and must not mistake a copy it cannot
// read for an empty one. Invalid copies are logged here, with their key.
export async function readStoredJson<T>(store: JsonStore, key: string, schema: z.ZodType<T>): Promise<StoredJson<T>> {
    const raw = await store.get(key)
    if (!raw) return { status: 'missing' }
    let json: unknown
    try {
        json = JSON.parse(raw)
    } catch (error) {
        sharedLogger('lolesports').warn({ err: error, key }, `${key} is not JSON`)
        return { status: 'invalid' }
    }
    const result = schema.safeParse(json)
    if (result.success) return { status: 'ok', data: result.data }
    sharedLogger('lolesports').warn({ key, issue: z.prettifyError(result.error) }, `${key} does not match its schema`)
    return { status: 'invalid' }
}

// A copy that no longer matches its schema (an older writer, a hand edit) reads as missing,
// which suits readers whose next write replaces the whole value anyway.
export async function readValidJson<T>(store: JsonStore, key: string, schema: z.ZodType<T>): Promise<T | null> {
    const stored = await readStoredJson(store, key, schema)
    return stored.status === 'ok' ? stored.data : null
}

export async function writeJson(store: JsonStore, key: string, value: unknown, ttlSeconds: number) {
    await store.set(key, JSON.stringify(value), 'EX', ttlSeconds)
}
