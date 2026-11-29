import type { ProbuildQuery } from '@prosbase/shared/player'

import { ROLES, SUMMONER_REGIONS } from '@prosbase/shared/constants'

export type ProbuildFilterKey = Exclude<keyof ProbuildQuery, 'cursor' | 'limit'>

const RANKS = [
    { label: 'Challenger', value: 'CHALLENGER' },
    { label: 'Grandmaster+', value: 'GRANDMASTER' },
    { label: 'Master+', value: 'MASTER' },
    { label: 'Diamond+', value: 'DIAMOND' },
    { label: 'Emerald+', value: 'EMERALD' },
    { label: 'Platinum+', value: 'PLATINUM' },
    { label: 'Gold+', value: 'GOLD' },
    { label: 'Silver+', value: 'SILVER' },
    { label: 'Bronze+', value: 'BRONZE' },
    { label: 'Iron+', value: 'IRON' },
] as const

const REGION_CODES = SUMMONER_REGIONS.map(region => region.code)

export const REGION_OPTIONS = [
    { label: 'All Regions', value: '' },
    ...SUMMONER_REGIONS.map(region => ({
        label: region.name,
        value: region.code,
    })),
]

export const RANK_OPTIONS = [{ label: 'Any rank', value: '' }, ...RANKS]
const RANK_VALUES: ReadonlySet<string> = new Set(RANKS.map(rank => rank.value))
const PATCH_PATTERN = /^\d{1,2}\.\d{1,2}$/

const ADDRESS_FILTERS: Record<ProbuildFilterKey, (value: string) => boolean> = {
    championId: value => /^\d+$/.test(value),
    patch: value => PATCH_PATTERN.test(value),
    playerSlug: value => value.trim() !== '',
    rank: value => RANK_VALUES.has(value),
    region: value => (REGION_CODES as readonly string[]).includes(value),
    role: value => (ROLES as readonly string[]).includes(value),
}

export function applyFilterChoice(
    filters: ProbuildQuery,
    key: ProbuildFilterKey,
    chosen: null | string
): ProbuildQuery {
    const next = { ...filters }
    if (chosen) next[key] = chosen
    else Reflect.deleteProperty(next, key)
    return next
}

export function filtersFromAddress(
    searchParams: URLSearchParams,
    ignored: ProbuildQuery
): ProbuildQuery {
    const filters: ProbuildQuery = {}
    for (const [key, isValid] of Object.entries(ADDRESS_FILTERS) as [
        ProbuildFilterKey,
        (value: string) => boolean,
    ][]) {
        const value = searchParams.get(key)
        if (value && isValid(value) && ignored[key] === undefined)
            filters[key] = value
    }
    return filters
}
