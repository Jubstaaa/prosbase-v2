import type { RouteMeta } from '@prosbase/shared/api'

import { BRAND, breadcrumbNode, canonicalUrl, ogImageUrl } from './common.ts'

export function championMeta(
    siteUrl: string,
    path: string,
    c: { name: string; title: null | string }
): RouteMeta {
    const epithet = c.title ? `, ${c.title},` : ''

    return {
        canonical: canonicalUrl(siteUrl, path),
        description: `How pros build ${c.name}${c.title ? `, ${c.title}` : ''}: items, runes, summoner spells and skill order.`,
        h1: `${c.name} Pro Builds — Items, Runes and Skill Order`,
        intro: `See how professional League of Legends players build ${c.name}${epithet} including their most-picked item paths, rune setups, summoner spells and skill order, taken from recent pro solo queue games.`,
        jsonLd: [
            breadcrumbNode(siteUrl, [
                { name: 'Champions', path: '/champions' },
                { name: c.name, path },
            ]),
        ],
        ogImage: ogImageUrl(siteUrl, 'champion'),
        ogType: 'website',
        title: `${c.name} Pro Builds — Items, Runes & Skill Order | ${BRAND}`,
    }
}
