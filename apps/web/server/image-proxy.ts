import type { Context, Handler } from 'hono'
import { LRUCache } from 'lru-cache'
import { imageUpstream, type ImageUpstream } from '../src/lib/image-proxy-paths.ts'
import { createImageLoader, LaneFull, UpstreamMissing, type ImageLoad, type ImageLoaderOptions, type LoadedImage } from './image-loader.ts'

const RETRY_AFTER_SECONDS = '5'
const LOG_INTERVAL_MS = 60_000

// A wiki upload can be vandalised and reverted, and cb does not pin a revision (revision/latest is
// whatever the wiki holds now), so no wiki image is immutable: 30 days with a cache-buster, a day
// without one, bound how long a bad one lingers.
const CACHE_WIKI_BUSTED = 'public, max-age=2592000, stale-while-revalidate=86400'
const CACHE_WIKI_UNBUSTED = 'public, max-age=86400, stale-while-revalidate=86400'
const CACHE_SPLASH = 'public, max-age=604800, stale-while-revalidate=86400'
// Cheap for Cloudflare to absorb probing of paths the proxy will never serve.
const CACHE_UNSERVED_PATH = 'public, max-age=3600'
const CACHE_UPSTREAM_MISSING = 'public, max-age=300'
// A copy kept because its refetch failed or found the lane full may be outdated (it can be the
// very copy a newer cb asked to replace), so the edge asks again in five minutes instead of
// holding it for days.
const CACHE_STALE_FALLBACK = 'public, max-age=300'

export type ImageProxyOptions = ImageLoaderOptions

function cacheControl(upstream: ImageUpstream, { stale }: ImageLoad): string {
    if (stale) return CACHE_STALE_FALLBACK
    if (upstream.source === 'splash') return CACHE_SPLASH
    return upstream.revision === undefined ? CACHE_WIKI_UNBUSTED : CACHE_WIKI_BUSTED
}

function answer(c: Context, status: 200 | 404 | 502 | 503, cacheControlValue: string, image?: LoadedImage): Response {
    c.header('Cache-Control', cacheControlValue)
    c.header('Content-Security-Policy', "default-src 'none'")
    if (!image) return c.body(null, status)
    c.header('Content-Type', image.type)
    return c.body(image.body, status)
}

/** GET /img/*: validates the path against the codec and maps the loader's outcome to a response. */
export function createImageProxy(options: ImageProxyOptions = {}): Handler {
    const loader = createImageLoader(options)

    // An upstream that is down fails every request for its images; one line a minute per image
    // (or per full lane) says so without flooding the log.
    const recentlyLogged = new LRUCache<string, true>({ max: 1000, ttl: LOG_INTERVAL_MS })
    function logOnce(key: string, message: string, error: unknown): void {
        if (recentlyLogged.has(key)) return
        recentlyLogged.set(key, true)
        console.error(message, error)
    }

    return async (c) => {
        const { pathname, search } = new URL(c.req.url)
        const upstream = imageUpstream(pathname, search)
        if (!upstream) return answer(c, 404, CACHE_UNSERVED_PATH)

        try {
            const loaded = await loader.load(upstream)
            if (loaded.stale) {
                logOnce(`kept:${upstream.cacheKey}`, `[web] image proxy failed for ${pathname}, serving the copy it kept:`, loaded.cause)
            }
            return answer(c, 200, cacheControl(upstream, loaded), loaded.image)
        } catch (error) {
            if (error instanceof UpstreamMissing) {
                logOnce(`missing:${upstream.cacheKey}`, `[web] image proxy upstream has no ${pathname}:`, error)
                return answer(c, 404, CACHE_UPSTREAM_MISSING)
            }
            if (error instanceof LaneFull) {
                logOnce(`lane:${error.lane}`, `[web] ${error.message}, turning ${pathname} away:`, error)
                c.header('Retry-After', RETRY_AFTER_SECONDS)
                return answer(c, 503, 'no-store')
            }
            logOnce(`failed:${upstream.cacheKey}`, `[web] image proxy failed for ${pathname}:`, error)
            return answer(c, 502, 'no-store')
        }
    }
}
