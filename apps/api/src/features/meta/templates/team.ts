import type { JsonLdNode, RouteMeta } from '@prosbase/shared/api'

import { BRAND, breadcrumbNode, canonicalUrl, ogImageUrl } from './common.ts'

export function teamMeta(
    siteUrl: string,
    path: string,
    t: {
        name: string
        regionCode?: null | string
        roster?: string[]
        shortName: null | string
    }
): RouteMeta {
    const roster = t.roster?.length
        ? ` Current roster: ${t.roster.join(', ')}.`
        : ''
    const region = t.regionCode ? ` (${t.regionCode})` : ''

    const team: JsonLdNode = {
        '@type': 'SportsTeam',
        'name': t.name,
        'sport': 'League of Legends',
        'url': canonicalUrl(siteUrl, path),
    }
    if (t.shortName) team.alternateName = t.shortName
    if (t.roster?.length) {
        team.athlete = t.roster.map(name => ({ '@type': 'Person', name }))
    }

    return {
        canonical: canonicalUrl(siteUrl, path),
        description: `${t.name} roster, players and live pro builds on Prosbase.`,
        h1: `${t.name} — Roster and Pro Builds`,
        intro: `${t.name}${region} is a professional League of Legends team.${roster} See each player's solo queue rank, recent pro builds and match history on Prosbase.`,
        jsonLd: [
            team,
            breadcrumbNode(siteUrl, [
                { name: 'Teams', path: '/teams' },
                { name: t.name, path },
            ]),
        ],
        ogImage: ogImageUrl(siteUrl, 'team'),
        ogType: 'website',
        title: `${t.name} — Roster & Pro Builds | ${BRAND}`,
    }
}
