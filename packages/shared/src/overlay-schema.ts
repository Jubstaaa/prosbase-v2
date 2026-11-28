import { z } from 'zod'

import type { OverlayState } from './overlay.ts'

const pollOptionSchema = z.object({
    gameName: z.string().optional(),
    index: z.number().int(),
    label: z.string(),
    players: z.array(z.string().nullable()),
    playerSlugs: z.array(z.string()).optional(),
    region: z.string().optional(),
    tagLine: z.string().optional(),
    votes: z.number().int().nonnegative(),
})

const pollSchema = z.object({
    duration: z.number().optional(),
    options: z.array(pollOptionSchema),
    startedAt: z.number().optional(),
    status: z.enum(['idle', 'active', 'ended']),
    timeLeft: z.number().optional(),
    totalVotes: z.number().int().nonnegative(),
    winner: z.number().int().optional(),
})

export const overlayProPlayerShape = {
    championId: z.number().int(),
    gameName: z.string(),
    leaguePoints: z.number().nullable(),
    nationalities: z.array(z.string()),
    photo: z.string().nullable(),
    rank: z.string().nullable(),
    role: z.string().nullable().optional(),
    rosterName: z.string().nullable(),
    slug: z.string(),
    tagLine: z.string(),
    teamId: z.number().int().optional(),
}

const activeGameSchema = z.object({
    gameId: z.number(),
    gameLength: z.number(),
    gameStartTime: z.number().optional(),
    platformId: z.string(),
    proPlayers: z.array(z.object(overlayProPlayerShape)),
    region: z.string().optional(),
})

export const overlayStateSchema = z.discriminatedUnion('mode', [
    z.object({ mode: z.literal('idle') }),
    z.object({
        activeGames: z.array(activeGameSchema).optional(),
        mode: z.literal('poll'),
        poll: pollSchema,
    }),
    z.object({
        gameName: z.string().min(1),
        mode: z.literal('spectating'),
        region: z.string().min(1),
        tagLine: z.string().min(1),
    }),
])

export type SchemaMatchesType = Assert<
    [Parsed, OverlayState] extends [OverlayState, Parsed] ? true : false
>
type Assert<T extends true> = T
type Parsed = z.infer<typeof overlayStateSchema>
