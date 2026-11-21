import { SUMMONER_REGIONS } from '@prosbase/shared'
import type { RegionCode } from '@prosbase/shared'
import { z } from 'zod'

const REGION_CODES = new Map<string, RegionCode>(
    SUMMONER_REGIONS.flatMap(({ code, region: platformId }) => [
        [code.toLowerCase(), code],
        [platformId, code],
    ]),
)

// Takes the site's code (EUW) or Riot's platform id (euw1) in any case and yields the code,
// the form summoners.region is stored in.
export const regionSchema = z
    .string()
    .trim()
    .toLowerCase()
    .refine((value) => REGION_CODES.has(value), 'Unknown region')
    .transform((value) => REGION_CODES.get(value)!)

// Riot IDs go into Riot's URL path with only encodeURI applied (inside twisted), which leaves
// path and query delimiters alone. Those, and dot segments, are refused; Riot's own naming
// rules are left to Riot, which answers 404 for a name that cannot exist.
function riotIdPart(maxLength: number) {
    return z
        .string()
        .trim()
        .min(1)
        .max(maxLength)
        .regex(/^[^/\\?#]+$/, 'Contains characters a Riot ID cannot have')
        .refine((value) => !/^\.+$/.test(value), 'Contains characters a Riot ID cannot have')
}

export const gameNameSchema = riotIdPart(32)
export const tagLineSchema = riotIdPart(8)

export const riotIdQuerySchema = z.object({
    gameName: gameNameSchema,
    tagLine: tagLineSchema,
    region: regionSchema.default('EUW'),
})
