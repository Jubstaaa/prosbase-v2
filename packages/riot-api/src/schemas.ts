import { z } from 'zod'

const matchParticipantSchema = z.object({
    assists: z.number(),
    championId: z.number(),
    champLevel: z.number(),
    deaths: z.number(),
    doubleKills: z.number(),
    goldEarned: z.number(),
    item0: z.number(),
    item1: z.number(),
    item2: z.number(),
    item3: z.number(),
    item4: z.number(),
    item5: z.number(),
    item6: z.number(),
    kills: z.number(),
    pentaKills: z.number(),
    perks: z.object({
        statPerks: z.object({
            defense: z.number(),
            flex: z.number(),
            offense: z.number(),
        }),
        styles: z.array(
            z.object({
                description: z.string(),
                selections: z.array(z.object({ perk: z.number() })),
                style: z.number(),
            })
        ),
    }),
    puuid: z.string(),
    quadraKills: z.number(),
    riotIdGameName: z.string(),
    riotIdTagline: z.string(),
    roleBoundItem: z.number().optional(),
    summoner1Casts: z.number(),
    summoner1Id: z.number(),
    summoner2Casts: z.number(),
    summoner2Id: z.number(),
    teamId: z.number(),
    teamPosition: z.string(),
    totalAllyJungleMinionsKilled: z.number(),
    totalDamageDealt: z.number(),
    totalDamageDealtToChampions: z.number(),
    totalDamageTaken: z.number(),
    totalEnemyJungleMinionsKilled: z.number(),
    totalMinionsKilled: z.number(),
    tripleKills: z.number(),
    visionScore: z.number(),
    wardsKilled: z.number(),
    wardsPlaced: z.number(),
    win: z.boolean(),
})

const objectiveSchema = z.object({ kills: z.number() })

const matchTeamSchema = z.object({
    bans: z.array(z.object({ championId: z.number(), pickTurn: z.number() })),
    objectives: z.object({
        baron: objectiveSchema,
        dragon: objectiveSchema,
        horde: objectiveSchema.optional(),
        inhibitor: objectiveSchema,
        riftHerald: objectiveSchema,
        tower: objectiveSchema,
    }),
    teamId: z.number(),
    win: z.boolean(),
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

export const activeGameQueueSchema = z.object({
    gameQueueConfigId: z.number().optional(),
})

export const activeGameSchema = z.object({
    bannedChampions: z.array(
        z.object({
            championId: z.number(),
            pickTurn: z.number(),
            teamId: z.number(),
        })
    ),
    gameId: z.number(),
    gameLength: z.number(),
    gameQueueConfigId: z.number(),
    gameStartTime: z.number(),
    observers: z.object({ encryptionKey: z.string() }),
    participants: z.array(
        z.object({
            championId: z.number(),
            perks: z
                .object({
                    perkIds: z.array(z.number()),
                    perkSubStyle: z.number(),
                })
                .optional(),
            puuid: z.string().nullable(),
            riotId: z.string().optional(),
            spell1Id: z.number(),
            spell2Id: z.number(),
            teamId: z.number(),
        })
    ),
    platformId: z.string(),
})
export type RiotActiveGame = z.infer<typeof activeGameSchema>
