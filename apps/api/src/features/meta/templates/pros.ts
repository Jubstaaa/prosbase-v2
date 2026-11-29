import type { RouteMeta } from '@prosbase/shared/api'

import { BRAND, breadcrumbNode, canonicalUrl, ogImageUrl } from './common.ts'

const ROLE_LABELS: Record<string, string> = {
    bot: 'Bot Lane',
    jungle: 'Jungle',
    mid: 'Mid Lane',
    support: 'Support',
    top: 'Top Lane',
}

export function roleProsMeta(
    siteUrl: string,
    path: string,
    role: string
): null | RouteMeta {
    const key = role.toLowerCase()
    const label = ROLE_LABELS[key]
    if (!label) return null

    return {
        canonical: canonicalUrl(siteUrl, path),
        description: `Every professional League of Legends ${label.toLowerCase()} player tracked on Prosbase, with their team, league and solo queue accounts.`,
        h1: `Professional ${label} Players`,
        intro: `Professional League of Legends players who play ${label.toLowerCase()}, with the team and league they compete in and the solo queue accounts matched to them. Open a player to see their builds, records and current rank.`,
        jsonLd: [
            breadcrumbNode(siteUrl, [
                { name: 'Pro Players', path: '/pros' },
                { name: label, path },
            ]),
        ],
        ogImage: ogImageUrl(siteUrl, 'pros'),
        ogType: 'website',
        title: `${label} Pros — Pro ${label} Players | ${BRAND}`,
    }
}
