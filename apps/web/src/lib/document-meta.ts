import type { RouteMeta } from '@prosbase/shared/api'

import { getChampionSplash, getPlayerHeroImage } from './images.ts'

export interface HeroImage {
    className: 'pb-shell-photo' | 'pb-shell-splash'
    height: number
    url: string
    width: number
}

export interface MetaResponse {
    headers: Record<string, string>
    redirect?: string
    status: 200 | 301 | 404 | 410 | 503
}

const JSON_LD_ESCAPES: Record<string, string> = {
    '\u2028': '\\u2028',
    '\u2029': '\\u2029',
    '<': '\\u003c',
}

export function heroImage(m: {
    championId?: string | undefined
    playerPhoto?: string | undefined
}): HeroImage | null {
    if (m.playerPhoto)
        return {
            className: 'pb-shell-photo',
            height: 260,
            url: getPlayerHeroImage(m.playerPhoto),
            width: 352,
        }
    if (m.championId)
        return {
            className: 'pb-shell-splash',
            height: 400,
            url: getChampionSplash(m.championId),
            width: 1280,
        }
    return null
}

export function jsonLdPayload(node: object): string {
    return JSON.stringify({
        '@context': 'https://schema.org',
        ...node,
    }).replaceAll(/[<\u2028\u2029]/g, char => JSON_LD_ESCAPES[char] ?? char)
}

export function metaQueryKey(pathname: string) {
    return ['meta', pathname] as const
}

export function metaResponse(meta: RouteMeta | undefined): MetaResponse {
    if (!meta) {
        return {
            headers: { 'Cache-Control': 'no-store', 'Retry-After': '120' },
            status: 503,
        }
    }

    if (meta.status === 301 && meta.redirect) {
        return { headers: {}, redirect: meta.redirect, status: 301 }
    }

    if (meta.status === 404 || meta.status === 410) {
        return {
            headers: { 'Cache-Control': 'public, max-age=0, s-maxage=60' },
            status: meta.status,
        }
    }

    return {
        headers: {
            'Cache-Control':
                'public, max-age=0, s-maxage=300, stale-while-revalidate=60',
            'CDN-Cache-Control':
                'public, s-maxage=300, stale-while-revalidate=60',
        },
        status: 200,
    }
}

export function unavailableMeta(siteUrl: string, path: string): RouteMeta {
    return {
        canonical: `${siteUrl}${path}`,
        description:
            'Prosbase data is temporarily unavailable. Please try again shortly.',
        h1: 'Temporarily Unavailable',
        intro: 'Live data is temporarily unavailable. Please try again in a few moments.',
        noindex: true,
        ogImage: `${siteUrl}/og/default.png`,
        ogType: 'website',
        title: 'Prosbase — Temporarily Unavailable',
    }
}
