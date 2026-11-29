import type { RouteMeta } from '@prosbase/shared/api'

import { BRAND, canonicalUrl, ogImageUrl } from './common.ts'

export function notFoundMeta(siteUrl: string, path: string): RouteMeta {
    return {
        canonical: canonicalUrl(siteUrl, path),
        description: 'The page you are looking for does not exist on Prosbase.',
        h1: 'Page Not Found',
        intro: 'The page you are looking for does not exist. Browse pro players, teams, leagues and champion builds from the links below.',
        noindex: true,
        ogImage: ogImageUrl(siteUrl, 'default'),
        ogType: 'website',
        status: 404,
        title: `Page Not Found | ${BRAND}`,
    }
}

export function redirectMeta(siteUrl: string, target: string): RouteMeta {
    return {
        canonical: canonicalUrl(siteUrl, target),
        description: '',
        noindex: true,
        ogImage: ogImageUrl(siteUrl, 'default'),
        ogType: 'website',
        redirect: target,
        status: 301,
        title: BRAND,
    }
}

export function unavailableMeta(siteUrl: string, path: string): RouteMeta {
    return {
        canonical: canonicalUrl(siteUrl, path),
        description:
            'Prosbase data is temporarily unavailable. Please try again shortly.',
        h1: 'Temporarily Unavailable',
        intro: 'Live data is temporarily unavailable. Please try again in a few moments.',
        noindex: true,
        ogImage: ogImageUrl(siteUrl, 'default'),
        ogType: 'website',
        status: 503,
        title: `${BRAND} — Temporarily Unavailable`,
    }
}
