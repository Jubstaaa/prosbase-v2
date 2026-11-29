import type { RouteMeta } from '@prosbase/shared/api'

import { BRAND, breadcrumbNode, canonicalUrl, ogImageUrl } from './common.ts'

export function leagueMeta(
    siteUrl: string,
    path: string,
    l: { name: string; teams?: string[] }
): RouteMeta {
    const teamList = l.teams?.length
        ? ` Active teams: ${l.teams.join(', ')}.`
        : ''

    return {
        canonical: canonicalUrl(siteUrl, path),
        description: `${l.name} teams, players and pro builds on Prosbase.`,
        h1: `${l.name} — Teams and Players`,
        intro: `${l.name} is a professional League of Legends league.${teamList} Open a team to see its roster, player ranks and recent pro builds.`,
        jsonLd: [
            {
                '@type': 'SportsOrganization',
                'name': l.name,
                'sport': 'League of Legends',
                'url': canonicalUrl(siteUrl, path),
            },
            breadcrumbNode(siteUrl, [
                { name: 'Leagues', path: '/leagues' },
                { name: l.name, path },
            ]),
        ],
        ogImage: ogImageUrl(siteUrl, 'league'),
        ogType: 'website',
        title: `${l.name} — Teams & Players | ${BRAND}`,
    }
}
