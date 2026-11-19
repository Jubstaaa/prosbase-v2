export const SUMMONER_REGIONS = [
    { code: 'EUW', name: 'Europe West', region: 'euw1' },
    { code: 'KR', name: 'Korea', region: 'kr' },
    { code: 'NA', name: 'North America', region: 'na1' },
    { code: 'EUNE', name: 'Europe Nordic & East', region: 'eun1' },
    { code: 'BR', name: 'Brazil', region: 'br1' },
    { code: 'LAN', name: 'Latin America North', region: 'la1' },
    { code: 'LAS', name: 'Latin America South', region: 'la2' },
    { code: 'OCE', name: 'Oceania', region: 'oc1' },
    { code: 'TR', name: 'Turkey', region: 'tr1' },
    { code: 'RU', name: 'Russia', region: 'ru' },
    { code: 'JP', name: 'Japan', region: 'jp1' },
    { code: 'PH', name: 'Philippines', region: 'ph2' },
    { code: 'SG', name: 'Singapore', region: 'sg2' },
    { code: 'TH', name: 'Thailand', region: 'th2' },
    { code: 'TW', name: 'Taiwan', region: 'tw2' },
    { code: 'VN', name: 'Vietnam', region: 'vn2' },
    { code: 'ME', name: 'Middle East', region: 'me1' },
] as const

export const RANKS = [
    'IRON IV',
    'IRON III',
    'IRON II',
    'IRON I',
    'BRONZE IV',
    'BRONZE III',
    'BRONZE II',
    'BRONZE I',
    'SILVER IV',
    'SILVER III',
    'SILVER II',
    'SILVER I',
    'GOLD IV',
    'GOLD III',
    'GOLD II',
    'GOLD I',
    'PLATINUM IV',
    'PLATINUM III',
    'PLATINUM II',
    'PLATINUM I',
    'EMERALD IV',
    'EMERALD III',
    'EMERALD II',
    'EMERALD I',
    'DIAMOND IV',
    'DIAMOND III',
    'DIAMOND II',
    'DIAMOND I',
    'MASTER I',
    'GRANDMASTER I',
    'CHALLENGER I',
] as const

// The single source of rank order: every score and tier filter is derived from RANKS.
export const RANK_TIERS: string[] = [...new Set(RANKS.map((rank) => rank.split(' ')[0]!))]

// Riot gives these no divisions; they share one LP ladder.
export const APEX_TIERS: string[] = RANK_TIERS.slice(RANK_TIERS.indexOf('MASTER'))

export function tiersAtOrAbove(tier: string): string[] | null {
    const index = RANK_TIERS.indexOf(tier.toUpperCase())
    return index < 0 ? null : RANK_TIERS.slice(index)
}

export const SOCIAL_PLATFORMS = ['TWITTER', 'TWITCH', 'YOUTUBE', 'INSTAGRAM', 'FACEBOOK', 'WEBSITE'] as const

export const RANKED_SOLO_QUEUE_ID = 420
export const RANKED_FLEX_QUEUE_ID = 440
export const ARAM_QUEUE_ID = 450

export type SummonerRegionCode = (typeof SUMMONER_REGIONS)[number]['code']
export type Region = (typeof SUMMONER_REGIONS)[number]['region']
export type RankTier = (typeof RANKS)[number] | 'UNRANKED'
export type SocialPlatform = (typeof SOCIAL_PLATFORMS)[number]
export type Role = 'top' | 'jungle' | 'mid' | 'bot' | 'support'
export type RoleType = 'player' | 'coach' | 'analyst' | 'manager'
