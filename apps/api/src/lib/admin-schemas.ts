import { PROFILE_REQUEST_STATUSES } from '@prosbase/db/schema'
import { z } from 'zod'
import { gameNameSchema, regionSchema, tagLineSchema } from './riot-schemas.ts'

const id = z.number().int()
const requiredText = z.string().trim().min(1)
const optionalText = z.string().nullish()
const optionalDate = z
    .string()
    .nullish()
    .refine((value) => !value || !Number.isNaN(Date.parse(value)), 'Invalid date')

export const loginSchema = z.object({
    password: z.string(),
    code: z.string().max(10).optional(),
})

export const summonerFetchSchema = z.object({
    gameName: gameNameSchema,
    tagLine: tagLineSchema,
    region: regionSchema,
})

export const summonerCreateSchema = z.object({
    puuid: z.string().min(1).max(100),
    gameName: z.string().min(1).max(255),
    tagLine: z.string().min(1).max(20),
    region: z.string().min(1).max(10),
    profileIcon: id.nullish(),
    summonerLevel: id.nullish(),
    rank: z.string().max(50).nullish(),
    leaguePoints: id.nullish(),
    wins: id.nullish(),
    losses: id.nullish(),
})

export const summonerAssignSchema = z.object({
    playerId: id.nullable(),
})

export const manualPlayerSchema = z.object({
    rosterName: requiredText,
    realName: optionalText,
    role: optionalText,
    teamId: id.nullish(),
    birthdate: optionalText,
    photo: optionalText,
    nationalities: z.array(z.string()).optional(),
    socialLinks: z.array(z.object({ platform: z.string(), link: z.string() })).optional(),
    summonerIds: z.array(z.string()).optional(),
})

export const womenLeagueSchema = z.object({
    womenLeague: z.boolean(),
})

export const mergePlayerSchema = z.object({
    targetPlayerId: id,
})

export const pentakillVideoSchema = z.object({
    playerId: id,
    championId: id,
    url: requiredText,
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
    splitId: id,
    regionCode: requiredText,
    endAt: optionalDate,
})

export const regionWindowUpdateSchema = z.object({
    endAt: optionalDate,
    isArchived: z.boolean().optional(),
})

export const profileRequestStatusSchema = z.object({
    status: z.enum(PROFILE_REQUEST_STATUSES),
})

export type SummonerCreateInput = z.infer<typeof summonerCreateSchema>
export type ManualPlayerInput = z.infer<typeof manualPlayerSchema>
export type PentakillVideoInput = z.infer<typeof pentakillVideoSchema>
export type SeasonInput = z.infer<typeof seasonSchema>
export type SplitCreateInput = z.infer<typeof splitCreateSchema>
export type SplitUpdateInput = z.infer<typeof splitUpdateSchema>
export type RegionWindowInput = z.infer<typeof regionWindowSchema>
export type RegionWindowUpdateInput = z.infer<typeof regionWindowUpdateSchema>
