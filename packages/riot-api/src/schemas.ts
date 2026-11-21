import { z } from 'zod'

// Only the fields something reads are declared, so a field Riot adds or drops that nobody
// reads never fails a call. Undeclared fields are dropped: the worker copies match fields
// into its own rows, and the API hands an active game to the web, which reads only these.

const matchParticipantSchema = z.object({
    puuid: z.string(),
    riotIdGameName: z.string(),
    riotIdTagline: z.string(),
    championId: z.number(),
    champLevel: z.number(),
    teamId: z.number(),
    teamPosition: z.string(),
    kills: z.number(),
    deaths: z.number(),
    assists: z.number(),
    item0: z.number(),
    item1: z.number(),
    item2: z.number(),
    item3: z.number(),
    item4: z.number(),
    item5: z.number(),
    item6: z.number(),
    roleBoundItem: z.number().optional(),
    goldEarned: z.number(),
    totalMinionsKilled: z.number(),
    totalAllyJungleMinionsKilled: z.number(),
    totalEnemyJungleMinionsKilled: z.number(),
    totalDamageDealt: z.number(),
    totalDamageDealtToChampions: z.number(),
    totalDamageTaken: z.number(),
    wardsKilled: z.number(),
    wardsPlaced: z.number(),
    visionScore: z.number(),
    doubleKills: z.number(),
    tripleKills: z.number(),
    quadraKills: z.number(),
    pentaKills: z.number(),
    summoner1Casts: z.number(),
    summoner2Casts: z.number(),
    summoner1Id: z.number(),
    summoner2Id: z.number(),
    perks: z.object({
        statPerks: z.object({ defense: z.number(), flex: z.number(), offense: z.number() }),
        styles: z.array(
            z.object({
                description: z.string(),
                style: z.number(),
                selections: z.array(z.object({ perk: z.number() })),
            }),
        ),
    }),
    win: z.boolean(),
})

const objectiveSchema = z.object({ kills: z.number() })

const matchTeamSchema = z.object({
    teamId: z.number(),
    win: z.boolean(),
    bans: z.array(z.object({ championId: z.number(), pickTurn: z.number() })),
    objectives: z.object({
        baron: objectiveSchema,
        dragon: objectiveSchema,
        inhibitor: objectiveSchema,
        riftHerald: objectiveSchema,
        tower: objectiveSchema,
        horde: objectiveSchema.optional(),
    }),
})

export const matchSchema = z.object({
    info: z.object({
        gameDuration: z.number(),
        gameStartTimestamp: z.number(),
        gameVersion: z.string(),
        participants: z.array(matchParticipantSchema),
        teams: z.array(matchTeamSchema),
    }),
})
export type RiotMatch = z.infer<typeof matchSchema>

// Spectator answers for every game a player is in: custom games have no queue id and co-op
// games have bots without a puuid. Only the queue is read first; the full schema below
// applies to ranked solo games alone.
export const activeGameQueueSchema = z.object({ gameQueueConfigId: z.number().optional() })

// The API reads the queue, timing and participants; the web's live-game panel also shows
// spells, the keystone, Riot IDs and bans. Riot sends a null puuid for a bot.
export const activeGameSchema = z.object({
    gameId: z.number(),
    gameQueueConfigId: z.number(),
    gameStartTime: z.number(),
    gameLength: z.number(),
    platformId: z.string(),
    observers: z.object({ encryptionKey: z.string() }),
    participants: z.array(
        z.object({
            puuid: z.string().nullable(),
            teamId: z.number(),
            championId: z.number(),
            spell1Id: z.number(),
            spell2Id: z.number(),
            riotId: z.string().optional(),
            perks: z.object({ perkIds: z.array(z.number()), perkSubStyle: z.number() }).optional(),
        }),
    ),
    bannedChampions: z.array(z.object({ championId: z.number(), teamId: z.number(), pickTurn: z.number() })),
})
export type RiotActiveGame = z.infer<typeof activeGameSchema>
