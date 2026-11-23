import { createDdragon } from '@lolmath/ddragon'
import championIds from './champion-icon-ids.json'

// The site serves third-party images under /img so the browser reuses its connection to
// prosbase.com instead of opening one per image host. This module is the only place that maps
// between the two URL spaces; the browser, the web server and the Vite dev proxy all use it, and
// the server trusts nothing it does not decode here.

export type ImageUpstream =
    | {
          source: 'fandom'
          url: string
          width: number
          // The public URL carries Fandom's cb, which changes with each new upload, so a cache may
          // keep it longer. It is not a fixed revision: revision/latest is whatever the wiki holds.
          cacheBusted: boolean
      }
    | { source: 'splash'; url: string; cacheBusted: false }

const FANDOM_ORIGIN = 'https://static.wikia.nocookie.net'

/** The host behind each /img/{source}/ path; the Vite dev server proxies to these. */
export const IMAGE_UPSTREAM_ORIGINS: Record<ImageUpstream['source'], string> = {
    fandom: FANDOM_ORIGIN,
    splash: 'https://ddragon.leagueoflegends.com',
}

/** The widest wiki image served: the player page's hero photo. */
export const HERO_IMAGE_WIDTH = 640

const FANDOM_UPLOADS = '/lolesports_gamepedia_en/images'
const SERVED_WIDTHS = [64, 96, 256, HERO_IMAGE_WIDTH]

// MediaWiki's hashed upload layout: /images/{first hex digit}/{first two hex digits}/{file}.
const STORED_FANDOM_PATH =
    /^\/lolesports_gamepedia_en\/images\/(?<d1>[0-9a-f])\/(?<d2>[0-9a-f]{2})\/(?<file>[^/]+)(?:\/revision\/latest(?:\/scale-to-width-down\/\d+)?)?$/
const PROXIED_FANDOM_PATH = /^\/img\/fandom\/(?<d1>[0-9a-f])\/(?<d2>[0-9a-f]{2})\/(?<file>[^/]+)\/w(?<width>\d+)\.webp$/
// Only the base skin: it is the one splash the site shows.
const PROXIED_SPLASH_PATH = /^\/img\/splash\/(?<id>[A-Za-z]+)_0\.webp$/
// An SVG upload is fine: Fandom's thumbnailer rasterises it, and the server never passes SVG on.
const FILE_NAME = /^[A-Za-z0-9._()%'-]{1,200}$/
const IMAGE_EXTENSION = /\.(?:png|jpe?g|webp|gif|svg)$/i
// A MediaWiki timestamp, YYYYMMDDHHMMSS.
const REVISION = /^\d{14}$/
const REVISION_QUERY = /^cb=\d{14}$/
// eslint-disable-next-line no-control-regex -- control characters are exactly what it rejects
const CONTROL_CHARACTER = /[\u0000-\u001f\u007f]/

const knownChampions = new Set<string>(championIds)
const splashImages = createDdragon({ language: 'en_US' }).images

// Rounded up, so the image is never blurred below the size asked for; NaN takes the largest.
function servedWidth(width: number): number {
    return SERVED_WIDTHS.find((served) => served >= width) ?? HERO_IMAGE_WIDTH
}

function decodesSafely(file: string): boolean {
    try {
        const decoded = decodeURIComponent(file)
        return !decoded.includes('/') && !decoded.includes('\\') && !decoded.includes('..') && !CONTROL_CHARACTER.test(decoded)
    } catch {
        return false
    }
}

// %25 is refused so a name decodes the same however many times something decodes it.
function isSafeFileName(file: string): boolean {
    return FILE_NAME.test(file) && IMAGE_EXTENSION.test(file) && !file.includes('..') && !file.includes('%25') && decodesSafely(file)
}

/** The site's own path for a Leaguepedia upload at (at least) `width` px, or null when `url` is not one it serves. */
export function fandomImagePath(url: string, width: number): string | null {
    if (!URL.canParse(url)) return null
    const parsed = new URL(url)
    if (parsed.origin !== FANDOM_ORIGIN || parsed.username || parsed.password) return null

    const { d1, d2, file } = STORED_FANDOM_PATH.exec(parsed.pathname)?.groups ?? {}
    if (!d1 || !d2 || !file || !isSafeFileName(file)) return null

    const revision = parsed.searchParams.get('cb')
    const query = revision !== null && REVISION.test(revision) ? `?cb=${revision}` : ''
    return `/img/fandom/${d1}/${d2}/${file}/w${servedWidth(width)}.webp${query}`
}

/** The site's own path for a champion's base splash, or null for a champion it does not list yet. */
export function championSplashPath(championId: string): string | null {
    return knownChampions.has(championId) ? `/img/splash/${championId}_0.webp` : null
}

function fandomUpstream(pathname: string, query: string | null): ImageUpstream | null {
    const { d1, d2, file, width } = PROXIED_FANDOM_PATH.exec(pathname)?.groups ?? {}
    if (!d1 || !d2 || !file || !width || !isSafeFileName(file)) return null
    const servedWidth = SERVED_WIDTHS.find((served) => String(served) === width)
    if (servedWidth === undefined) return null
    if (query !== null && !REVISION_QUERY.test(query)) return null

    return {
        source: 'fandom',
        url: `${FANDOM_ORIGIN}${FANDOM_UPLOADS}/${d1}/${d2}/${file}/revision/latest/scale-to-width-down/${servedWidth}`,
        width: servedWidth,
        cacheBusted: query !== null,
    }
}

function splashUpstream(pathname: string, query: string | null): ImageUpstream | null {
    const id = PROXIED_SPLASH_PATH.exec(pathname)?.groups?.id
    if (query !== null || !id || !knownChampions.has(id)) return null
    return { source: 'splash', url: splashImages.splash(id, 0), cacheBusted: false }
}

/**
 * The upstream image behind one of the site's /img paths, or null when the path is not one it
 * serves. The query must be exactly what the builders emit (none, or a wiki revision), so no
 * other query can mint a new edge cache entry.
 */
export function imageUpstream(pathAndQuery: string): ImageUpstream | null {
    if (!pathAndQuery.startsWith('/img/')) return null
    const queryStart = pathAndQuery.indexOf('?')
    const pathname = queryStart === -1 ? pathAndQuery : pathAndQuery.slice(0, queryStart)
    const query = queryStart === -1 ? null : pathAndQuery.slice(queryStart + 1)

    return fandomUpstream(pathname, query) ?? splashUpstream(pathname, query)
}

/** The path (and query) on the upstream host behind an /img path, or null when the path is not one the site serves. */
export function imageUpstreamPath(pathAndQuery: string): string | null {
    const upstream = imageUpstream(pathAndQuery)
    if (!upstream) return null
    const { pathname, search } = new URL(upstream.url)
    return `${pathname}${search}`
}
