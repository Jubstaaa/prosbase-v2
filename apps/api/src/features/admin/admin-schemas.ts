import { PROFILE_REQUEST_STATUSES } from '@prosbase/db/schema'
import { z } from 'zod'
import { gameNameSchema, regionSchema, tagLineSchema } from '../../lib/riot-schemas.ts'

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
    region: regionSchema,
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

const URL_SCHEME = /^[a-z][a-z\d+.-]*:/i

// The player page renders a stored link as an href, so only web links are kept. The old
// dashboard stored links without a scheme and the editor sends stored links back on every
// save, so those are read as https rather than refused.
const webLink = z
    .string()
    .trim()
    .transform((link) => (URL_SCHEME.test(link) ? link : `https://${link}`))
    // abort: a link that is not a URL must stop here, or the refine below throws on new URL().
    .pipe(z.url({ protocol: /^https?$/, hostname: z.regexes.domain, abort: true }).max(512))
    .refine((link) => {
        const { username, password } = new URL(link)
        return !username && !password
    }, 'A link cannot carry a user name or password')

const socialLink = z.strictObject({
    platform: z.string().max(50),
    link: webLink,
})

// Strict, because a field this schema does not know is a client from another release: zod
// would drop it, and a dropped puuids list once unlinked every account of the player.
export const manualPlayerSchema = z.strictObject({
    rosterName: requiredText,
    realName: optionalText,
    role: optionalText,
    teamId: id.nullish(),
    birthdate: optionalText,
    photo: optionalText,
    nationalities: z.array(z.string().max(10)).max(10).optional(),
    socialLinks: z.array(socialLink).max(20).optional(),
    // Left out, the player keeps the accounts it has; an empty list releases them all.
    puuids: z.array(z.string().min(1).max(100)).max(50).optional(),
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
