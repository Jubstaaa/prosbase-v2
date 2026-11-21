import { z } from 'zod'
import type { OverlayState } from './overlay.ts'

// Unknown keys are stripped, not rejected: the desktop forwards /api/live/active games
// as-is, and their spectator encryption key has no business on the public overlay.
const pollOptionSchema = z.object({
    index: z.number().int(),
    label: z.string(),
    players: z.array(z.string().nullable()),
    playerSlugs: z.array(z.string()).optional(),
    region: z.string().optional(),
    gameName: z.string().optional(),
    tagLine: z.string().optional(),
    votes: z.number().int().nonnegative(),
})

const pollSchema = z.object({
    status: z.enum(['idle', 'active', 'ended']),
    options: z.array(pollOptionSchema),
    winner: z.number().int().optional(),
    timeLeft: z.number().optional(),
    totalVotes: z.number().int().nonnegative(),
    startedAt: z.number().optional(),
    duration: z.number().optional(),
})

// A shape rather than a schema so the desktop can build a strict object from it and the API a
// stripping one, from the same fields.
export const overlayProPlayerShape = {
    rosterName: z.string().nullable(),
    slug: z.string(),
    role: z.string().nullable().optional(),
    photo: z.string().nullable(),
    nationalities: z.array(z.string()),
    championId: z.number().int(),
    teamId: z.number().int().optional(),
    gameName: z.string(),
    tagLine: z.string(),
    rank: z.string().nullable(),
    leaguePoints: z.number().nullable(),
}

const activeGameSchema = z.object({
    gameId: z.number(),
    platformId: z.string(),
    gameLength: z.number(),
    gameStartTime: z.number().optional(),
    region: z.string().optional(),
    proPlayers: z.array(z.object(overlayProPlayerShape)),
})

export const overlayStateSchema = z.discriminatedUnion('mode', [
    z.object({ mode: z.literal('idle') }),
    z.object({ mode: z.literal('poll'), poll: pollSchema, activeGames: z.array(activeGameSchema).optional() }),
    z.object({
        mode: z.literal('spectating'),
        region: z.string().min(1),
        gameName: z.string().min(1),
        tagLine: z.string().min(1),
    }),
])

// Fails type-check if the schema and the shared type drift apart in either direction.
type Parsed = z.infer<typeof overlayStateSchema>
const _schemaMatchesType: [Parsed, OverlayState] extends [OverlayState, Parsed] ? true : never = true
void _schemaMatchesType
