import { sharedLogger } from '@prosbase/shared/logger'
import { z } from 'zod'

// Upstream payload shapes, trimmed to the fields the normalizers read. The feed is
// unofficial and omits or reshapes fields freely (TBD teams, pre-game frames, old seasons),
// so a field that is missing or of the wrong type reads as absent instead of failing the
// whole payload, and unknown fields pass through untouched.
const optional = <T extends z.ZodType>(schema: T) => schema.optional().catch(undefined)
const text = optional(z.string())
const nullableText = optional(z.string().nullable())
const count = optional(z.number())
// One malformed element (a null stream, a string where a team was) must not cost its
// valid siblings, so elements are checked one by one and only the bad ones are dropped.
// Debug, not warn: the live feed is polled every 10 s and would repeat the same line.
const list = <T extends z.ZodType>(item: T) =>
    optional(
        z.array(z.unknown()).transform((elements) => {
            const valid: z.output<T>[] = []
            for (const element of elements) {
                const result = item.safeParse(element)
                if (result.success) valid.push(result.data)
            }
            const dropped = elements.length - valid.length
            if (dropped > 0)
                sharedLogger('lolesports').debug({ dropped, kept: valid.length }, `Dropped ${dropped} malformed feed list elements`)
            return valid
        }),
    )

const rawMedia = z.looseObject({ provider: text, parameter: text, locale: text })
export type RawMedia = z.infer<typeof rawMedia>

const rawEventTeam = z.looseObject({
    id: text,
    name: text,
    code: text,
    image: text,
    result: optional(z.looseObject({ outcome: nullableText, gameWins: count }).nullable()),
    record: optional(z.looseObject({ wins: count, losses: count }).nullable()),
})
export type RawEventTeam = z.infer<typeof rawEventTeam>

const rawLeague = z.looseObject({ id: text, slug: text, name: text, image: text })
export type RawLeague = z.infer<typeof rawLeague>

export const rawLeaguesResponse = z.looseObject({ data: optional(z.looseObject({ leagues: list(rawLeague) })) })
export type RawLeaguesResponse = z.infer<typeof rawLeaguesResponse>

const rawScheduleEvent = z.looseObject({
    startTime: text,
    state: text,
    type: text,
    blockName: nullableText,
    league: optional(rawLeague),
    match: optional(z.looseObject({ id: text, teams: list(rawEventTeam), strategy: optional(z.looseObject({ count })) })),
    streams: list(rawMedia),
})
export type RawScheduleEvent = z.infer<typeof rawScheduleEvent>

export const rawScheduleResponse = z.looseObject({
    data: optional(
        z.looseObject({
            schedule: optional(
                z.looseObject({
                    pages: optional(z.looseObject({ older: nullableText, newer: nullableText })),
                    events: list(rawScheduleEvent),
                }),
            ),
        }),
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
                    id: text,
                    type: text,
                    blockName: nullableText,
                    league: optional(rawLeague),
                    tournament: optional(z.looseObject({ id: text })),
                    streams: list(rawMedia),
                    match: optional(
                        z.looseObject({
                            teams: list(rawEventTeam),
                            strategy: optional(z.looseObject({ count })),
                            games: list(rawGame),
                        }),
                    ),
                }),
            ),
        }),
    ),
})
export type RawEventDetailsResponse = z.infer<typeof rawEventDetailsResponse>

const rawParticipantMetadata = z.looseObject({
    participantId: count,
    esportsPlayerId: text,
    summonerName: text,
    championId: text,
    role: text,
})
export type RawParticipantMetadata = z.infer<typeof rawParticipantMetadata>

const rawTeamMetadata = z.looseObject({ esportsTeamId: text, participantMetadata: list(rawParticipantMetadata) })
export type RawTeamMetadata = z.infer<typeof rawTeamMetadata>

const rawWindowParticipant = z.looseObject({
    participantId: count,
    totalGold: count,
    level: count,
    kills: count,
    deaths: count,
    assists: count,
    creepScore: count,
    currentHealth: count,
    maxHealth: count,
})
export type RawWindowParticipant = z.infer<typeof rawWindowParticipant>

const rawWindowTeam = z.looseObject({
    totalGold: count,
    inhibitors: count,
    towers: count,
    barons: count,
    totalKills: count,
    dragons: list(z.string()),
    participants: list(rawWindowParticipant),
})
export type RawWindowTeam = z.infer<typeof rawWindowTeam>

const rawWindowFrame = z.looseObject({
    rfc460Timestamp: text,
    gameState: text,
    blueTeam: optional(rawWindowTeam),
    redTeam: optional(rawWindowTeam),
})
export type RawWindowFrame = z.infer<typeof rawWindowFrame>

export const rawWindow = z.looseObject({
    esportsGameId: text,
    gameMetadata: optional(
        z.looseObject({
            patchVersion: text,
            blueTeamMetadata: optional(rawTeamMetadata),
            redTeamMetadata: optional(rawTeamMetadata),
        }),
    ),
    frames: list(rawWindowFrame),
})
export type RawWindow = z.infer<typeof rawWindow>

const rawDetailsParticipant = z.looseObject({
    participantId: count,
    level: count,
    kills: count,
    deaths: count,
    assists: count,
    creepScore: count,
    totalGoldEarned: count,
    items: list(z.number()),
    killParticipation: count,
    championDamageShare: count,
    wardsPlaced: count,
})
export type RawDetailsParticipant = z.infer<typeof rawDetailsParticipant>

export const rawDetails = z.looseObject({
    frames: list(z.looseObject({ rfc460Timestamp: text, participants: list(rawDetailsParticipant) })),
})
export type RawDetails = z.infer<typeof rawDetails>

export const rawTournamentsResponse = z.looseObject({
    data: optional(
        z.looseObject({
            leagues: list(
                z.looseObject({
                    tournaments: list(z.looseObject({ id: text, slug: text, startDate: text, endDate: text })),
                }),
            ),
        }),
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
                            slug: text,
                            sections: list(
                                z.looseObject({
                                    name: text,
                                    matches: list(z.looseObject({ id: text, state: text, teams: list(rawEventTeam) })),
                                    rankings: list(z.looseObject({ ordinal: count, teams: list(rawEventTeam) })),
                                }),
                            ),
                        }),
                    ),
                }),
            ),
        }),
    ),
})
export type RawStandingsResponse = z.infer<typeof rawStandingsResponse>
