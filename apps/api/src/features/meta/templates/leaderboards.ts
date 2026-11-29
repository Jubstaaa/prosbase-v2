import type { RouteMeta } from '@prosbase/shared/api'

import { BRAND, breadcrumbNode, canonicalUrl, ogImageUrl } from './common.ts'

export function regionLeaderboardMeta(
    siteUrl: string,
    path: string,
    region: { code: string; name: string }
): RouteMeta {
    return {
        canonical: canonicalUrl(siteUrl, path),
        description: `Solo queue leaderboard for professional League of Legends players on ${region.name} (${region.code}), ranked by LP with win rate, team and league.`,
        h1: `${region.name} Pro Player Leaderboard`,
        intro: `Professional League of Legends players ranked on the ${region.name} (${region.code}) solo queue ladder, with their current LP, win rate, team and league. Ranks refresh continuously from the Riot API.`,
        jsonLd: [
            breadcrumbNode(siteUrl, [
                { name: 'Leaderboards', path: '/leaderboards' },
                { name: region.code, path },
            ]),
        ],
        ogImage: ogImageUrl(siteUrl, 'default'),
        ogType: 'website',
        title: `${region.code} Leaderboard — Top Ranked LoL Pros in ${region.name} | ${BRAND}`,
    }
}
