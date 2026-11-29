export const RANK_TIERS = [
    'iron',
    'bronze',
    'silver',
    'gold',
    'platinum',
    'emerald',
    'diamond',
    'master',
    'grandmaster',
    'challenger',
    'unranked',
] as const

type RankTier = (typeof RANK_TIERS)[number]

export function isRankTier(value: string): value is RankTier {
    return (RANK_TIERS as readonly string[]).includes(value)
}
