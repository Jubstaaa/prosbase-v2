import type { JsonLdNode, RouteMeta } from '@prosbase/shared/api'

import { BRAND, breadcrumbNode, canonicalUrl, ogImageUrl } from './common.ts'

export function esportsMatchMeta(
    siteUrl: string,
    path: string,
    m: {
        blockName: null | string
        league: string
        startTime: null | string
        teams: string[]
    }
): RouteMeta {
    const matchup =
        m.teams.length >= 2 ? `${m.teams[0]} vs ${m.teams[1]}` : 'Match'
    const stage = [m.league, m.blockName].filter(Boolean).join(' ')

    const event: JsonLdNode = {
        '@type': 'SportsEvent',
        'competitor': m.teams.map(name => ({ '@type': 'SportsTeam', name })),
        'name': `${matchup} — ${stage}`,
        'sport': 'League of Legends',
        'url': canonicalUrl(siteUrl, path),
    }
    if (m.startTime) event.startDate = m.startTime

    return {
        canonical: canonicalUrl(siteUrl, path),
        description: `${matchup} in ${stage}: live score, in-game stats, lineups and replays on Prosbase.`,
        h1: `${matchup} — ${stage}`,
        intro: `${matchup} in ${stage}. Series score, live gold and objectives, player stats and links to the broadcast and replays.`,
        jsonLd: [
            event,
            breadcrumbNode(siteUrl, [
                { name: 'Esports', path: '/esports' },
                { name: matchup, path },
            ]),
        ],
        ogImage: ogImageUrl(siteUrl, 'live'),
        ogType: 'website',
        title: `${matchup} — ${stage} | ${BRAND}`,
    }
}
