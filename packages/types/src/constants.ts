export const RANKED_SOLO_QUEUE_ID = 420

export const REGIONS = [
    'br1', 'eun1', 'euw1', 'jp1', 'kr',
    'la1', 'la2', 'na1', 'oc1', 'ru',
    'tr1', 'ph2', 'sg2', 'th2', 'tw2', 'vn2',
] as const

export const ROUTING_REGIONS = {
    americas: ['br1', 'la1', 'la2', 'na1'],
    europe: ['eun1', 'euw1', 'tr1', 'ru'],
    asia: ['jp1', 'kr'],
    sea: ['oc1', 'ph2', 'sg2', 'th2', 'tw2', 'vn2'],
} as const

export const ROLES = ['TOP', 'JUNGLE', 'MIDDLE', 'BOTTOM', 'UTILITY'] as const

export const ROLE_TYPES = ['player', 'coach', 'streamer'] as const

export const RANK_ORDER = [
    'IRON IV', 'IRON III', 'IRON II', 'IRON I',
    'BRONZE IV', 'BRONZE III', 'BRONZE II', 'BRONZE I',
    'SILVER IV', 'SILVER III', 'SILVER II', 'SILVER I',
    'GOLD IV', 'GOLD III', 'GOLD II', 'GOLD I',
    'PLATINUM IV', 'PLATINUM III', 'PLATINUM II', 'PLATINUM I',
    'EMERALD IV', 'EMERALD III', 'EMERALD II', 'EMERALD I',
    'DIAMOND IV', 'DIAMOND III', 'DIAMOND II', 'DIAMOND I',
    'MASTER I',
    'GRANDMASTER I',
    'CHALLENGER I',
] as const

export type Region = typeof REGIONS[number]
export type Role = typeof ROLES[number]
export type RoleType = typeof ROLE_TYPES[number]
export type RankTier = typeof RANK_ORDER[number]

export function getRoutingRegion(region: Region): string {
    for (const [routing, regions] of Object.entries(ROUTING_REGIONS)) {
        if ((regions as readonly string[]).includes(region)) return routing
    }
    return 'europe'
}
