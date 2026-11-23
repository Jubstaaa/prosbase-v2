import { createDdragon } from '@lolmath/ddragon'
import championIds from './champion-icon-ids.json'

// The site serves third-party images under /img so the browser reuses its connection to
// prosbase.com instead of opening one per image host. This module is the only place that maps
// between the two URL spaces; the browser, the web server and the Vite dev proxy all use it, and
// the server trusts nothing it does not decode here.

export interface ImageUpstream {
    source: 'fandom' | 'splash'
    url: string
    // The URL names a fixed file revision, so its bytes never change.
    pinned: boolean
}

const FANDOM_ORIGIN = 'https://static.wikia.nocookie.net'

/** The host behind each /img/{source}/ path; the Vite dev server proxies to these. */
export const IMAGE_UPSTREAM_ORIGINS: Record<ImageUpstream['source'], string> = {
    fandom: FANDOM_ORIGIN,
    splash: 'https://ddragon.leagueoflegends.com',
}
const FANDOM_UPLOADS = '/lolesports_gamepedia_en/images'
const LARGEST_WIDTH = 640
const SERVED_WIDTHS = [64, 96, 256, LARGEST_WIDTH]

// MediaWiki's hashed upload layout: /images/{first hex digit}/{first two hex digits}/{file}.
const STORED_FANDOM_PATH =
    /^\/lolesports_gamepedia_en\/images\/(?<d1>[0-9a-f])\/(?<d2>[0-9a-f]{2})\/(?<file>[^/]+)(?:\/revision\/latest(?:\/scale-to-width-down\/\d+)?)?$/
const PROXIED_FANDOM_PATH = /^\/img\/fandom\/(?<d1>[0-9a-f])\/(?<d2>[0-9a-f]{2})\/(?<file>[^/]+)\/w(?<width>\d+)\.webp$/
const PROXIED_SPLASH_PATH = /^\/img\/splash\/(?<id>[A-Za-z]+)_(?<skin>0|[1-9]\d?)\.webp$/
// An SVG upload is fine: Fandom's thumbnailer rasterises it, and the server never passes SVG on.
const FILE_NAME = /^[A-Za-z0-9._()%'-]{1,200}$/
const IMAGE_EXTENSION = /\.(?:png|jpe?g|webp|gif|svg)$/i
const REVISION = /^\d+$/

const knownChampions = new Set<string>(championIds)
const splashImages = createDdragon({ language: 'en_US' }).images

function servedWidth(width: number): number {
    return SERVED_WIDTHS.find((served) => served >= width) ?? LARGEST_WIDTH
}

function decodesSafely(file: string): boolean {
    try {
        const decoded = decodeURIComponent(file)
        return !decoded.includes('/') && !decoded.includes('\\') && !decoded.includes('..')
    } catch {
        return false
    }
}

function isSafeFileName(file: string): boolean {
    return FILE_NAME.test(file) && IMAGE_EXTENSION.test(file) && !file.includes('..') && decodesSafely(file)
}

function revisionQuery(revision: string | null): string {
    return revision !== null && REVISION.test(revision) ? `?cb=${revision}` : ''
}

/** The site's own path for a Leaguepedia upload at (at least) `width` px, or null when `url` is not one. */
export function fandomImagePath(url: string, width: number): string | null {
    if (!URL.canParse(url)) return null
    const parsed = new URL(url)
    if (parsed.origin !== FANDOM_ORIGIN) return null

    const { d1, d2, file } = STORED_FANDOM_PATH.exec(parsed.pathname)?.groups ?? {}
    if (!d1 || !d2 || !file || !isSafeFileName(file)) return null

    return `/img/fandom/${d1}/${d2}/${file}/w${servedWidth(width)}.webp${revisionQuery(parsed.searchParams.get('cb'))}`
}

/** The site's own path for a champion's base splash, or null for a champion it does not list yet. */
export function championSplashPath(championId: string): string | null {
    return knownChampions.has(championId) ? `/img/splash/${championId}_0.webp` : null
}

function fandomUpstream(pathname: string, query: URLSearchParams): ImageUpstream | null {
    const { d1, d2, file, width } = PROXIED_FANDOM_PATH.exec(pathname)?.groups ?? {}
    if (!d1 || !d2 || !file || !width || !isSafeFileName(file)) return null
    if (!SERVED_WIDTHS.some((served) => String(served) === width)) return null

    const revision = query.get('cb')
    if (revision !== null && !REVISION.test(revision)) return null

    return {
        source: 'fandom',
        url: `${FANDOM_ORIGIN}${FANDOM_UPLOADS}/${d1}/${d2}/${file}/revision/latest/scale-to-width-down/${width}${revisionQuery(revision)}`,
        pinned: revision !== null,
    }
}

function splashUpstream(pathname: string): ImageUpstream | null {
    const { id, skin } = PROXIED_SPLASH_PATH.exec(pathname)?.groups ?? {}
    if (!id || !skin || !knownChampions.has(id)) return null
    return { source: 'splash', url: splashImages.splash(id, Number(skin)), pinned: false }
}

/** The upstream image behind one of the site's /img paths (with its query), or null when the path is not one it serves. */
export function imageUpstream(pathAndQuery: string): ImageUpstream | null {
    if (!pathAndQuery.startsWith('/img/')) return null
    const queryStart = pathAndQuery.indexOf('?')
    const pathname = queryStart === -1 ? pathAndQuery : pathAndQuery.slice(0, queryStart)
    const query = new URLSearchParams(queryStart === -1 ? '' : pathAndQuery.slice(queryStart + 1))

    return fandomUpstream(pathname, query) ?? splashUpstream(pathname)
}
