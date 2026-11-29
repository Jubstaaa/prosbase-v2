import type { RouteMeta } from '@prosbase/shared/api'

import { BRAND, breadcrumbNode, canonicalUrl, ogImageUrl } from './common.ts'

export function patchProbuildsMeta(
    siteUrl: string,
    path: string,
    patch: string
): RouteMeta {
    return {
        canonical: canonicalUrl(siteUrl, path),
        description: `Item builds, runes and skill orders professional League of Legends players used on patch ${patch}.`,
        h1: `Patch ${patch} Pro Builds`,
        intro: `Item builds, runes, summoner spells and skill orders taken from professional League of Legends solo queue games played on patch ${patch}. Filter by champion, role, region or player.`,
        jsonLd: [
            breadcrumbNode(siteUrl, [
                { name: 'Pro Builds', path: '/probuilds' },
                { name: `Patch ${patch}`, path },
            ]),
        ],
        ogImage: ogImageUrl(siteUrl, 'probuilds'),
        ogType: 'website',
        title: `Patch ${patch} Pro Builds — LoL Items, Runes & Skill Orders | ${BRAND}`,
    }
}
