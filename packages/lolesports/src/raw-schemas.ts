import { sharedLogger } from '@prosbase/shared/logger'
import { z } from 'zod'

const optional = <T extends z.ZodType>(schema: T) =>
    schema.optional().catch(undefined)
const text = optional(z.string())
const nullableText = optional(z.string().nullable())
const count = optional(z.number())

const list = <T extends z.ZodType>(item: T) =>
    optional(
        z.array(z.unknown()).transform(elements => {
            const valid: z.output<T>[] = []
            for (const element of elements) {
                const result = item.safeParse(element)
                if (result.success) valid.push(result.data)
            }
            const dropped = elements.length - valid.length
            if (dropped > 0)
                sharedLogger('lolesports').debug(
                    { dropped, kept: valid.length },
                    `Dropped ${dropped} malformed feed list elements`
                )
            return valid
        })
    )

const rawMedia = z.looseObject({
    locale: text,
    parameter: text,
    provider: text,
})
export type RawMedia = z.infer<typeof rawMedia>

const rawEventTeam = z.looseObject({
    code: text,
    id: text,
    image: text,
    name: text,
    record: optional(z.looseObject({ losses: count, wins: count }).nullable()),
    result: optional(
        z.looseObject({ gameWins: count, outcome: nullableText }).nullable()
    ),
})
export type RawEventTeam = z.infer<typeof rawEventTeam>

const rawLeague = z.looseObject({
    id: text,
    image: text,
    name: text,
    slug: text,
})
export type RawLeague = z.infer<typeof rawLeague>

export const rawLeaguesResponse = z.looseObject({
    data: optional(z.looseObject({ leagues: list(rawLeague) })),
})
export type RawLeaguesResponse = z.infer<typeof rawLeaguesResponse>

const rawScheduleEvent = z.looseObject({
    blockName: nullableText,
    league: optional(rawLeague),
    match: optional(
        z.looseObject({
            id: text,
            strategy: optional(z.looseObject({ count })),
            teams: list(rawEventTeam),
        })
    ),
    startTime: text,
    state: text,
    streams: list(rawMedia),
    type: text,
})
export type RawScheduleEvent = z.infer<typeof rawScheduleEvent>

export const rawScheduleResponse = z.looseObject({
    data: optional(
        z.looseObject({
            schedule: optional(
                z.looseObject({
                    events: list(rawScheduleEvent),
                    pages: optional(
                        z.looseObject({
                            newer: nullableText,
                            older: nullableText,
                        })
                    ),
                })
            ),
        })
    ),
})
export type RawScheduleResponse = z.infer<typeof rawScheduleResponse>

const rawGame = z.looseObject({
    id: text,
    number: count,
    state: text,
    teams: list(z.looseObject({ id: text, side: text })),
    vods: list(rawMedia),
})
export type RawGame = z.infer<typeof rawGame>

export const rawEventDetailsResponse = z.looseObject({
    data: optional(
        z.looseObject({
            event: optional(
                z.looseObject({
                    blockName: nullableText,
                    id: text,
                    league: optional(rawLeague),
                    match: optional(
                        z.looseObject({
                            games: list(rawGame),
                            strategy: optional(z.looseObject({ count })),
                            teams: list(rawEventTeam),
                        })
                    ),
                    streams: list(rawMedia),
                    tournament: optional(z.looseObject({ id: text })),
                    type: text,
                })
            ),
        })
    ),
})
export type RawEventDetailsResponse = z.infer<typeof rawEventDetailsResponse>

const rawParticipantMetadata = z.looseObject({
    championId: text,
    esportsPlayerId: text,
    participantId: count,
    role: text,
    summonerName: text,
})

const rawTeamMetadata = z.looseObject({
    esportsTeamId: text,
    participantMetadata: list(rawParticipantMetadata),
})
export type RawTeamMetadata = z.infer<typeof rawTeamMetadata>

const rawWindowParticipant = z.looseObject({
    assists: count,
    creepScore: count,
    currentHealth: count,
    deaths: count,
    kills: count,
    level: count,
    maxHealth: count,
    participantId: count,
    totalGold: count,
})
export type RawWindowParticipant = z.infer<typeof rawWindowParticipant>

const rawWindowTeam = z.looseObject({
    barons: count,
    dragons: list(z.string()),
    inhibitors: count,
    participants: list(rawWindowParticipant),
    totalGold: count,
    totalKills: count,
    towers: count,
})
export type RawWindowTeam = z.infer<typeof rawWindowTeam>

const rawWindowFrame = z.looseObject({
    blueTeam: optional(rawWindowTeam),
    gameState: text,
    redTeam: optional(rawWindowTeam),
    rfc460Timestamp: text,
})
export type RawWindowFrame = z.infer<typeof rawWindowFrame>

export const rawWindow = z.looseObject({
    esportsGameId: text,
    frames: list(rawWindowFrame),
    gameMetadata: optional(
        z.looseObject({
            blueTeamMetadata: optional(rawTeamMetadata),
            patchVersion: text,
            redTeamMetadata: optional(rawTeamMetadata),
        })
    ),
})
export type RawWindow = z.infer<typeof rawWindow>

const rawDetailsParticipant = z.looseObject({
    assists: count,
    championDamageShare: count,
    creepScore: count,
    deaths: count,
    items: list(z.number()),
    killParticipation: count,
    kills: count,
    level: count,
    participantId: count,
    totalGoldEarned: count,
    wardsPlaced: count,
})
export type RawDetailsParticipant = z.infer<typeof rawDetailsParticipant>

export const rawDetails = z.looseObject({
    frames: list(
        z.looseObject({
            participants: list(rawDetailsParticipant),
            rfc460Timestamp: text,
        })
    ),
})
export type RawDetails = z.infer<typeof rawDetails>

export const rawTournamentsResponse = z.looseObject({
    data: optional(
        z.looseObject({
            leagues: list(
                z.looseObject({
                    tournaments: list(
                        z.looseObject({
                            endDate: text,
                            id: text,
                            slug: text,
                            startDate: text,
                        })
                    ),
                })
            ),
        })
    ),
})
export type RawTournamentsResponse = z.infer<typeof rawTournamentsResponse>

export const rawStandingsResponse = z.looseObject({
    data: optional(
        z.looseObject({
            standings: list(
                z.looseObject({
                    stages: list(
                        z.looseObject({
                            name: text,
                            sections: list(
                                z.looseObject({
                                    matches: list(
                                        z.looseObject({
                                            id: text,
                                            state: text,
                                            teams: list(rawEventTeam),
                                        })
                                    ),
                                    name: text,
                                    rankings: list(
                                        z.looseObject({
                                            ordinal: count,
                                            teams: list(rawEventTeam),
                                        })
                                    ),
                                })
                            ),
                            slug: text,
                        })
                    ),
                })
            ),
        })
    ),
})
export type RawStandingsResponse = z.infer<typeof rawStandingsResponse>
