import { createHash } from 'crypto'
import { decodeHTML } from 'entities'
import type { CargoValue } from '../cargo.ts'

const WIKI_IMAGE_BASE = 'https://static.wikia.nocookie.net/lolesports_gamepedia_en/images'

export function normalizeWikiKey(value: CargoValue): string {
    return decodeHtmlEntities(value).trim().replace(/_/g, ' ').replace(/\s+/g, ' ')
}

export function decodeHtmlEntities(str: CargoValue): string {
    if (str == null) return ''
    // A non-breaking space stays a plain space, as before, so names and the slugs built from them do not change.
    return decodeHTML(String(str)).replaceAll(' ', ' ')
}

// MediaWiki stores file names with an upper-case first letter, and the hashed path is
// built from that stored name, so "esubaherdyn.jpg" lives under "Esubaherdyn.jpg".
export function wikiImageUrl(filename: string): string {
    const trimmed = filename.trim().replace(/\s/g, '_')
    const normalized = trimmed.charAt(0).toUpperCase() + trimmed.slice(1)
    const hash = createHash('md5').update(normalized).digest('hex')
    return `${WIKI_IMAGE_BASE}/${hash[0]}/${hash.substring(0, 2)}/${encodeURIComponent(normalized)}`
}

// Cargo returns fully numeric handles as JSON numbers rather than strings (e.g.
// FiveToEight's Twitter is 5287052, InternetHulk's Reddit is 1813424), so calling
// string methods on the raw value throws. Normalise before building the URL.
export function buildSocialLink(raw: CargoValue, prefix?: string): string | null {
    if (raw === undefined || raw === null) return null
    const value = String(raw).trim()
    if (value === '') return null
    if (value.startsWith('http')) return value
    return prefix ? `${prefix}${value}` : value
}
