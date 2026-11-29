import { PROFILE_REQUEST_STATUSES } from '@prosbase/db'
import { z } from 'zod'

import {
    gameNameSchema,
    regionSchema,
    tagLineSchema,
} from '../../domain/riot-schemas.ts'

const id = z.number().int()
const requiredText = z.string().trim().min(1)
const optionalText = z.string().nullish()
const optionalDate = z
    .string()
    .nullish()
    .refine(value => !value || !Number.isNaN(Date.parse(value)), 'Invalid date')

export const loginSchema = z.object({
    code: z.string().max(10).optional(),
    password: z.string(),
})

export const summonerFetchSchema = z.object({
    gameName: gameNameSchema,
    region: regionSchema,
    tagLine: tagLineSchema,
})

export const summonerCreateSchema = z.object({
    gameName: z.string().min(1).max(255),
    leaguePoints: id.nullish(),
    losses: id.nullish(),
    profileIcon: id.nullish(),
    puuid: z.string().min(1).max(100),
    rank: z.string().max(50).nullish(),
    region: regionSchema,
    summonerLevel: id.nullish(),
    tagLine: z.string().min(1).max(20),
    wins: id.nullish(),
})

export const summonerAssignSchema = z.object({
    playerId: id.nullable(),
})

const URL_SCHEME = /^[a-z][a-z\d+.-]*:/i

const webLink = z
    .string()
    .trim()
    .transform(link => (URL_SCHEME.test(link) ? link : `https://${link}`))

    .pipe(
        z
            .url({
                abort: true,
                hostname: z.regexes.domain,
                protocol: /^https?$/,
            })
            .max(512)
    )
    .refine(link => {
        const { password, username } = new URL(link)
        return !username && !password
    }, 'A link cannot carry a user name or password')

const socialLink = z.strictObject({
    link: webLink,
    platform: z.string().max(50),
})

export const manualPlayerSchema = z.strictObject({
    birthdate: optionalText,
    nationalities: z.array(z.string().max(10)).max(10).optional(),
    photo: optionalText,

    puuids: z.array(z.string().min(1).max(100)).max(50).optional(),
    realName: optionalText,
    role: optionalText,
    rosterName: requiredText,
    socialLinks: z.array(socialLink).max(20).optional(),
    teamId: id.nullish(),
})

export const womenLeagueSchema = z.object({
    womenLeague: z.boolean(),
})

export const mergePlayerSchema = z.object({
    targetPlayerId: id,
})

export const pentakillVideoSchema = z.object({
    championId: id,
    playerId: id,
    url: webLink,
})

export const seasonSchema = z.object({
    name: requiredText,
    order: id,
})

export const splitUpdateSchema = z.object({
    name: optionalText,
    order: id,
})

export const splitCreateSchema = splitUpdateSchema.extend({
    seasonId: id,
})

export const regionWindowSchema = z.object({
    endAt: optionalDate,
    regionCode: requiredText,
    splitId: id,
})

export const regionWindowUpdateSchema = z.object({
    endAt: optionalDate,
    isArchived: z.boolean().optional(),
})

export const profileRequestStatusSchema = z.object({
    status: z.enum(PROFILE_REQUEST_STATUSES),
})

export type ManualPlayerInput = z.infer<typeof manualPlayerSchema>
export type PentakillVideoInput = z.infer<typeof pentakillVideoSchema>
export type RegionWindowInput = z.infer<typeof regionWindowSchema>
export type RegionWindowUpdateInput = z.infer<typeof regionWindowUpdateSchema>
export type SeasonInput = z.infer<typeof seasonSchema>
export type SplitCreateInput = z.infer<typeof splitCreateSchema>
export type SplitUpdateInput = z.infer<typeof splitUpdateSchema>
export type SummonerCreateInput = z.infer<typeof summonerCreateSchema>
