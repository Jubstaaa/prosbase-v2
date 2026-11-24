import { createDdragon } from '@lolmath/ddragon'
import championIds from './champion-icon-ids.json'

// The site serves third-party images under /img so the browser reuses its connection to
// prosbase.com instead of opening one per image host. This module is the only place that maps
// between the two URL spaces; the browser, the web server and the Vite dev proxy all use it, and
// the server trusts nothing it does not decode here.

/** Which of the server's queues loads an image: the page's largest paint, or everything else. */
export type ImageLane = 'hero' | 'thumbnail'

export type ImageUpstream =
    | {
          source: 'fandom'
          url: string
          cacheKey: string
          width: number
          lane: ImageLane
          // Fandom's cb, a MediaWiki timestamp that changes with each upload. revision/latest is
          // whatever the wiki holds now either way; cb only busts caches.
          revision: string | undefined
      }
    | { source: 'splash'; url: string; cacheKey: string; lane: 'hero' }

/** The widest wiki image served: the player page's hero photo. */
export const HERO_IMAGE_WIDTH = 640
// Add-only: a width dropped from this list turns every edge-cached URL with it into a 404.
const SERVED_WIDTHS = [96, 256, HERO_IMAGE_WIDTH]

const FANDOM_ORIGIN = 'https://static.wikia.nocookie.net'
const FANDOM_HOST = new URL(FANDOM_ORIGIN).hostname
const FANDOM_UPLOADS = '/lolesports_gamepedia_en/images'
const splashImages = createDdragon({ language: 'en_US' }).images
const knownChampions = new Set<string>(championIds)

/** The host behind each /img/{source}/ path; the Vite dev server proxies to these. */
export const IMAGE_UPSTREAM_ORIGINS: Record<ImageUpstream['source'], string> = {
    fandom: FANDOM_ORIGIN,
    splash: new URL(splashImages.splash(championIds[0] ?? 'Ahri', 0)).origin,
}

// MediaWiki's hashed upload layout: /images/{first hex digit}/{first two hex digits}/{file}.
const STORED_FANDOM_PATH =
    /^\/lolesports_gamepedia_en\/images\/(?<d1>[0-9a-f])\/(?<d2>[0-9a-f]{2})\/(?<file>[^/]+)(?:\/revision\/latest(?:\/scale-to-width-down\/\d+)?)?$/
const REVISION_SUFFIX = /\/revision\/latest(?:\/scale-to-width-down\/\d+)?$/
const PROXIED_FANDOM_PATH = /^\/img\/fandom\/(?<d1>[0-9a-f])\/(?<d2>[0-9a-f]{2})\/(?<file>[^/]+)\/w(?<width>\d+)\.webp$/
// Only the base skin: it is the one splash the site shows.
const PROXIED_SPLASH_PATH = /^\/img\/splash\/(?<id>[A-Za-z]+)_0\.webp$/
// An SVG upload is fine: Fandom's thumbnailer rasterises it, and the server never passes SVG on.
const FILE_NAME = /^[A-Za-z0-9._()%'-]{1,200}$/
const IMAGE_EXTENSION = /\.(?:png|jpe?g|webp|gif|svg)$/i
const REVISION = /^(?<year>\d{4})(?<month>\d{2})(?<day>\d{2})(?<hour>\d{2})(?<minute>\d{2})(?<second>\d{2})$/
const REVISION_QUERY = /^\?cb=(?<revision>\d{14})$/
// eslint-disable-next-line no-control-regex -- control characters are exactly what it rejects
const CONTROL_CHARACTER = /[\u0000-\u001f\u007f]/
// Leaguepedia's uploads begin well after this; anything earlier is made up.
const EARLIEST_REVISION = Date.UTC(2005, 0, 1)
// A revision may run ahead of this server's clock by up to a day.
const REVISION_CLOCK_SKEW_MS = 24 * 60 * 60 * 1000

// Rounded up, so the image is never blurred below the size asked for; NaN takes the largest.
function servedWidth(width: number): number {
    return SERVED_WIDTHS.find((served) => served >= width) ?? HERO_IMAGE_WIDTH
}

function scaledUploadPath(uploadPath: string, width: number): string {
    return `${uploadPath}/revision/latest/scale-to-width-down/${width}`
}

/**
 * The UTC time a MediaWiki timestamp (YYYYMMDDHHMMSS) names, or NaN when it names no real moment.
 * Date.UTC rolls an out-of-range field over (Feb 30 into March), so the result is checked against
 * its fields. @internationalized/date parses this too, but it lives in a lazy page chunk and this
 * module is in the entry bundle every page loads.
 */
export function revisionTime(revision: string): number {
    const fields = REVISION.exec(revision)?.groups
    if (!fields) return NaN
    const [year, month, day, hour, minute, second] = [fields.year, fields.month, fields.day, fields.hour, fields.minute, fields.second].map(
        Number,
    )
    const time = Date.UTC(year ?? NaN, (month ?? NaN) - 1, day, hour, minute, second)
    const date = new Date(time)
    const matches =
        date.getUTCFullYear() === year &&
        date.getUTCMonth() + 1 === month &&
        date.getUTCDate() === day &&
        date.getUTCHours() === hour &&
        date.getUTCMinutes() === minute &&
        date.getUTCSeconds() === second
    return matches ? time : NaN
}

function isPlausibleRevision(revision: string, now: number): boolean {
    const time = revisionTime(revision)
    return time >= EARLIEST_REVISION && time <= now + REVISION_CLOCK_SKEW_MS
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

function proxiedFandomPath(parsed: URL, width: number): string | null {
    if (parsed.origin !== FANDOM_ORIGIN || parsed.username || parsed.password) return null
    const { d1, d2, file } = STORED_FANDOM_PATH.exec(parsed.pathname)?.groups ?? {}
    if (!d1 || !d2 || !file || !isSafeFileName(file)) return null

    // Only a cb the decoder accepts: any other would make the image the proxy's cached 404.
    const revision = parsed.searchParams.get('cb')
    const query = revision !== null && isPlausibleRevision(revision, Date.now()) ? `?cb=${revision}` : ''
    return `/img/fandom/${d1}/${d2}/${file}/w${width}.webp${query}`
}

/**
 * The URL to show for a stored image at (at least) `width` px: a Leaguepedia upload from the site's
 * own /img path, or, for one the proxy does not accept (an odd file name or layout), Fandom's own
 * resized copy. An image on any other host is used as it is.
 */
export function fandomImageUrl(url: string, width: number): string {
    if (!URL.canParse(url)) return url
    const parsed = new URL(url)
    if (parsed.hostname !== FANDOM_HOST) return url

    const served = servedWidth(width)
    const proxied = proxiedFandomPath(parsed, served)
    if (proxied) return proxied
    return `${FANDOM_ORIGIN}${scaledUploadPath(parsed.pathname.replace(REVISION_SUFFIX, ''), served)}${parsed.search}`
}

/** A champion's base splash: from the site for a champion it lists, else Data Dragon's unversioned URL. */
export function championSplashUrl(championId: string): string {
    return knownChampions.has(championId) ? `/img/splash/${championId}_0.webp` : splashImages.splash(championId, 0)
}

function fandomUpstream(pathname: string, search: string, now: number): ImageUpstream | null {
    const { d1, d2, file, width } = PROXIED_FANDOM_PATH.exec(pathname)?.groups ?? {}
    if (!d1 || !d2 || !file || !width || !isSafeFileName(file)) return null
    const imageWidth = SERVED_WIDTHS.find((served) => String(served) === width)
    if (imageWidth === undefined) return null

    const revision = search === '' ? undefined : REVISION_QUERY.exec(search)?.groups?.revision
    if (search !== '' && (revision === undefined || !isPlausibleRevision(revision, now))) return null

    const cacheKey = `${FANDOM_ORIGIN}${scaledUploadPath(`${FANDOM_UPLOADS}/${d1}/${d2}/${file}`, imageWidth)}`
    return {
        source: 'fandom',
        url: revision === undefined ? cacheKey : `${cacheKey}?cb=${revision}`,
        cacheKey,
        width: imageWidth,
        lane: imageWidth === HERO_IMAGE_WIDTH ? 'hero' : 'thumbnail',
        revision,
    }
}

function splashUpstream(pathname: string, search: string): ImageUpstream | null {
    const id = PROXIED_SPLASH_PATH.exec(pathname)?.groups?.id
    if (search !== '' || !id || !knownChampions.has(id)) return null
    const url = splashImages.splash(id, 0)
    return { source: 'splash', url, cacheKey: url, lane: 'hero' }
}

/**
 * The upstream image behind one of the site's /img paths, or null when it is not one the site
 * serves. `search` is the URL's query as URL.search gives it ('' or '?…') and must be exactly what
 * the builders emit (none, or a plausible wiki revision), so no other query can mint a new edge
 * cache entry.
 */
export function imageUpstream(pathname: string, search: string, now = Date.now()): ImageUpstream | null {
    if (!pathname.startsWith('/img/')) return null
    return fandomUpstream(pathname, search, now) ?? splashUpstream(pathname, search)
}

/** The path (and query) on the upstream host behind an /img request path, or null when the site does not serve it. */
export function imageUpstreamPath(pathAndQuery: string): string | null {
    const queryStart = pathAndQuery.indexOf('?')
    const pathname = queryStart === -1 ? pathAndQuery : pathAndQuery.slice(0, queryStart)
    const search = queryStart === -1 ? '' : pathAndQuery.slice(queryStart)
    const upstream = imageUpstream(pathname, search)
    if (!upstream) return null
    const { pathname: upstreamPathname, search: upstreamSearch } = new URL(upstream.url)
    return `${upstreamPathname}${upstreamSearch}`
}
