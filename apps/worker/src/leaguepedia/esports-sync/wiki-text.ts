import { decodeHTML } from 'entities'
import { createHash } from 'node:crypto'

import type { CargoValue } from '../cargo.ts'

const WIKI_IMAGE_BASE =
    'https://static.wikia.nocookie.net/lolesports_gamepedia_en/images'

export function buildSocialLink(
    raw: CargoValue,
    prefix?: string
): null | string {
    if (raw === undefined || raw === null) return null
    const value = String(raw).trim()
    if (value === '') return null
    if (value.startsWith('http')) return value
    return prefix ? `${prefix}${value}` : value
}

export function decodeHtmlEntities(str: CargoValue): string {
    if (str == null) return ''

    return decodeHTML(String(str)).replaceAll(' ', ' ')
}

export function normalizeWikiKey(value: CargoValue): string {
    return decodeHtmlEntities(value)
        .trim()
        .replaceAll('_', ' ')
        .replaceAll(/\s+/g, ' ')
}

export function wikiImageUrl(filename: string): string {
    const trimmed = filename.trim().replaceAll(/\s/g, '_')
    const normalized = trimmed.charAt(0).toUpperCase() + trimmed.slice(1)
    const hash = createHash('md5').update(normalized).digest('hex')
    return `${WIKI_IMAGE_BASE}/${hash[0]}/${hash.slice(0, 2)}/${encodeURIComponent(normalized)}`
}
