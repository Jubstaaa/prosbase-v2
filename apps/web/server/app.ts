import { Hono } from 'hono'
import type { Context, MiddlewareHandler } from 'hono'
import { serveStatic } from 'hono/bun'
import { proxy } from 'hono/proxy'
import { secureHeaders } from 'hono/secure-headers'
import { LRUCache } from 'lru-cache'
import type { RouteMeta } from '@prosbase/shared'
import { canonicalPath, injectHead, injectShell, metaResponse } from './app.utils.ts'

// 3s was cutting off cold reads that finish in ~3.2s and serving them as 503s, which for a
// crawler means the page does not get indexed at all. Waiting a little longer beats that.
const META_TIMEOUT_MS = 5000
const META_CACHE_LIMIT = 5000
const META_FRESH_MS = 60_000
const API_TIMEOUT_MS = 30_000
// Icons in public/ (most written by scripts/generate-icons.ts). Their names carry no content hash,
// so a week rather than forever: a regenerated icon reaches every visitor within one.
const SELF_HOSTED_ICONS = /^\/(ranks|runes|regions|champions)\//

export interface AppOptions {
    indexHtml: string
    apiOrigin: string
    siteUrl: string
    fetchApi?: (request: Request) => Promise<Response>
}

// A redirect or 404 is passed to the page but never cached, so it cannot replace the last
// good meta for a path. Throwing it out of the fetch is how a load skips the cache.
class UncachedMeta extends Error {
    constructor(readonly meta: RouteMeta) {
        super(`meta status ${meta.status}`)
    }
}

export function createApp({ indexHtml, apiOrigin, siteUrl, fetchApi = fetch }: AppOptions): Hono {
    const canonicalHost = URL.canParse(siteUrl) ? new URL(siteUrl).host.toLowerCase() : 'prosbase.com'

    // Last known-good meta per path. Entries younger than META_FRESH_MS are served
    // without asking the API again. Older ones are kept until evicted and replayed only
    // when /api/meta is unreachable, so a backend blip never becomes an indexable
    // "Failed to load data" page. Concurrent requests for a path share one lookup.
    const metaCache = new LRUCache<string, RouteMeta>({
        max: META_CACHE_LIMIT,
        ttl: META_FRESH_MS,
        noDeleteOnFetchRejection: true,
        noDeleteOnStaleGet: true,
        fetchMethod: async (path, _stale, { signal }) => {
            const res = await fetchApi(
                new Request(`${apiOrigin}/api/meta?path=${encodeURIComponent(path)}`, {
                    signal: AbortSignal.any([signal, AbortSignal.timeout(META_TIMEOUT_MS)]),
                }),
            )
            if (!res.ok) throw new Error(`status ${res.status}`)
            const meta = (await res.json()) as RouteMeta
            if (meta.status && meta.status !== 200) throw new UncachedMeta(meta)
            return meta
        },
    })

    function render(m: RouteMeta): string {
        return injectShell(injectHead(indexHtml, m), m)
    }

    async function lookupMeta(path: string): Promise<RouteMeta | undefined> {
        try {
            return await metaCache.fetch(path)
        } catch (error) {
            if (error instanceof UncachedMeta) return error.meta
            console.error(`[web] meta lookup failed for ${path}:`, error)
            return metaCache.get(path, { allowStale: true })
        }
    }

    function unavailableMeta(path: string): RouteMeta {
        return {
            title: 'Prosbase — Temporarily Unavailable',
            description: 'Prosbase data is temporarily unavailable. Please try again shortly.',
            canonical: `${siteUrl}${path}`,
            ogImage: `${siteUrl}/og/default.png`,
            ogType: 'website',
            noindex: true,
            h1: 'Temporarily Unavailable',
            intro: 'Live data is temporarily unavailable. Please try again in a few moments.',
        }
    }

    const app = new Hono()

    // No Content-Security-Policy yet: the pages load from several third-party origins
    // and an untested policy would break them. The headers that restrict loading are
    // switched off for the same reason:
    // - Cross-Origin-Resource-Policy would stop other sites from showing /og images.
    // - Cross-Origin-Opener-Policy and X-DNS-Prefetch-Control change how outbound
    //   links and third-party hosts behave, with nothing here that needs them.
    // Hono's Referrer-Policy default is no-referrer; embedded players and analytics
    // identify the embedding site by its origin, so keep the browser default explicit.
    // SAMEORIGIN only governs who may frame this site. It does not affect the players
    // the site embeds, nor the overlay, which OBS loads as a top-level page.
    app.use(
        '*',
        secureHeaders({
            referrerPolicy: 'strict-origin-when-cross-origin',
            strictTransportSecurity: 'max-age=31536000; includeSubDomains',
            xFrameOptions: 'SAMEORIGIN',
            crossOriginResourcePolicy: false,
            crossOriginOpenerPolicy: false,
            xDnsPrefetchControl: false,
        }),
    )

    // Cloudflare forwards the original Host, so retired hostnames (beta., www.)
    // arrive here under their own name and would otherwise serve the whole site as
    // a duplicate. 301 them onto the apex. Only *.prosbase.com is rewritten —
    // localhost and raw container IPs must keep working for health checks.
    app.use('*', async (c, next) => {
        const host = (c.req.header('host') ?? '').toLowerCase().split(':')[0]
        if (!host || host === canonicalHost || !host.endsWith(`.${canonicalHost}`)) return next()

        const url = new URL(c.req.url)
        const path = url.pathname.startsWith('/api/') ? url.pathname : canonicalPath(url.pathname)
        return c.redirect(`${siteUrl}${path}${url.search}`, 301)
    })

    app.get('/lol', (c) => c.redirect('/', 301))
    app.get('/lol/*', (c) => {
        const url = new URL(c.req.url)
        return c.redirect(`${canonicalPath(url.pathname)}${url.search}`, 301)
    })

    const proxyToApi = async (c: Context, pathname: string) => {
        const url = new URL(c.req.url)
        // The timer only covers the wait for the API to start answering; it is cleared
        // before the body is streamed so a long download is not cut off halfway.
        const timeout = new AbortController()
        const timer = setTimeout(() => timeout.abort(), API_TIMEOUT_MS)

        try {
            return await proxy(`${apiOrigin}${pathname}${url.search}`, {
                raw: c.req.raw,
                customFetch: fetchApi,
                signal: AbortSignal.any([c.req.raw.signal, timeout.signal]),
            })
        } catch (error) {
            console.error(`[web] API proxy failed for ${c.req.method} ${url.pathname}:`, error)
            return c.json({ error: 'Upstream unavailable' }, 502)
        } finally {
            clearTimeout(timer)
        }
    }

    // The raw path, not c.req.path: Hono decodes it, and a decoded backslash is read as a
    // slash upstream, so ..%5C would climb out of /api on the API origin.
    app.all('/api/*', (c) => proxyToApi(c, new URL(c.req.url).pathname))
    // The API builds the sitemaps from the database; the image itself is built without one.
    app.get('/sitemap.xml', (c) => proxyToApi(c, '/api/sitemap.xml'))
    app.get('/sitemaps/:file{[a-z0-9-]+\\.xml}', (c) => proxyToApi(c, `/api/sitemaps/${c.req.param('file')}`))

    const staticFiles = serveStatic({
        root: './dist',
        onFound: (_path, c) => {
            if (c.req.path.startsWith('/assets/')) {
                c.header('Cache-Control', 'public, max-age=31536000, immutable')
            } else if (SELF_HOSTED_ICONS.test(c.req.path)) {
                c.header('Cache-Control', 'public, max-age=604800, stale-while-revalidate=86400')
            }
        },
    })

    const filesOnly: MiddlewareHandler = (c, next) => {
        if (/\.[a-z0-9]+$/i.test(new URL(c.req.url).pathname)) return staticFiles(c, next)
        return next()
    }
    app.use('*', filesOnly)

    app.all('/assets/*', (c) => c.notFound())

    // Collapse trailing and repeated slashes so /pros/ and /pros can never both be indexed.
    app.use('*', async (c, next) => {
        const url = new URL(c.req.url)
        if ((url.pathname.length > 1 && url.pathname.endsWith('/')) || url.pathname.includes('//')) {
            return c.redirect(`${canonicalPath(url.pathname)}${url.search}`, 301)
        }
        return next()
    })

    app.get('*', async (c) => {
        const path = c.req.path
        const meta = await lookupMeta(path)
        const { status, headers, redirect } = metaResponse(meta)

        if (redirect) return c.redirect(`${redirect}${new URL(c.req.url).search}`, 301)

        for (const [name, value] of Object.entries(headers)) c.header(name, value)
        return c.html(render(meta ?? unavailableMeta(path)), status)
    })

    return app
}
