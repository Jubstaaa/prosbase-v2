import type { JsonLdNode } from '@prosbase/shared/api'

export const BRAND = 'Prosbase'

export const LEGAL_ENTITY = 'TOGSEL-FZCO'

export function breadcrumbNode(
    siteUrl: string,
    trail: { name: string; path: string }[]
): JsonLdNode {
    return {
        '@type': 'BreadcrumbList',
        'itemListElement': trail.map((item, index) => ({
            '@type': 'ListItem',
            'item': canonicalUrl(siteUrl, item.path),
            'name': item.name,
            'position': index + 1,
        })),
    }
}

export function canonicalUrl(siteUrl: string, path: string): string {
    return `${trimSlash(siteUrl)}${path}`
}

export function ogImageUrl(siteUrl: string, type: string): string {
    return `${trimSlash(siteUrl)}/og/${type}.png`
}

export function trimSlash(value: string): string {
    return value.replace(/\/+$/, '')
}
