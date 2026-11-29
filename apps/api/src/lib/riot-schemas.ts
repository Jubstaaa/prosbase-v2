import type { RegionCode } from '@prosbase/shared/constants'

import { SUMMONER_REGIONS } from '@prosbase/shared/constants'
import { z } from 'zod'

const REGION_CODES = new Map<string, RegionCode>(
    SUMMONER_REGIONS.flatMap(({ code, region: platformId }) => [
        [code.toLowerCase(), code],
        [platformId, code],
    ])
)

export const regionSchema = z
    .string()
    .trim()
    .toLowerCase()
    .refine(value => REGION_CODES.has(value), 'Unknown region')
    .transform(value => {
        const code = REGION_CODES.get(value)
        if (code === undefined) throw new Error(`Unknown region ${value}`)
        return code
    })

function riotIdPart(maxLength: number) {
    return z
        .string()
        .trim()
        .min(1)
        .max(maxLength)
        .regex(/^[^/\\?#]+$/, 'Contains characters a Riot ID cannot have')
        .refine(
            value => !/^\.+$/.test(value),
            'Contains characters a Riot ID cannot have'
        )
}

export const gameNameSchema = riotIdPart(32)
export const tagLineSchema = riotIdPart(8)

export const riotIdQuerySchema = z.object({
    gameName: gameNameSchema,
    region: regionSchema.default('EUW'),
    tagLine: tagLineSchema,
})
