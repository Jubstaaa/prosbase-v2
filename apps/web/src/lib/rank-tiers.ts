// The tiers with a self-hosted emblem in public/ranks, written by scripts/generate-icons.ts.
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
