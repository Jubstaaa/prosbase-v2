import { Hono } from 'hono'
import { serveStatic } from 'hono/serve-static'
import { stat } from 'node:fs/promises'
import { join } from 'node:path'
import { proxy } from 'hono/proxy'
import { secureHeaders } from 'hono/secure-headers'
import type { RouteMeta } from '@prosbase/types'
import { canonicalPath, injectHead, injectShell, metaResponse } from './serve.utils.ts'

// 3s was cutting off cold reads that finish in ~3.2s and serving them as 503s, which for a
// crawler means the page does not get indexed at all. Waiting a little longer beats that.
const META_TIMEOUT_MS = 5000
const META_CACHE_LIMIT = 5000
const META_FRESH_MS = 60_000
const API_TIMEOUT_MS = 30_000

export interface AppOptions {
    indexHtml: string
    apiOrigin: string
    siteUrl: string
    fetchApi?: (request: Request) => Promise<Response>
}

interface CachedMeta {
    meta: RouteMeta
    fetchedAt: number
}

export function createApp({ indexHtml, apiOrigin, siteUrl, fetchApi = fetch }: AppOptions): Hono {
    const canonicalHost = URL.canParse(siteUrl) ? new URL(siteUrl).host.toLowerCase() : 'prosbase.com'

    // Last known-good meta per path. Entries younger than META_FRESH_MS are served
    // without asking the API again. Older ones are replayed only when /api/meta is
    // unreachable, so a backend blip never becomes an indexable "Failed to load
    // data" page.
    const metaCache = new Map<string, CachedMeta>()

    function render(m: RouteMeta): string {
        return injectShell(injectHead(indexHtml, m), m)
    }

    function rememberMeta(path: string, meta: RouteMeta): void {
        if (meta.status && meta.status !== 200) return
        metaCache.delete(path)
        if (metaCache.size >= META_CACHE_LIMIT) {
            const oldest = metaCache.keys().next().value
            if (oldest !== undefined) metaCache.delete(oldest)
        }
        metaCache.set(path, { meta, fetchedAt: Date.now() })
    }

    async function fetchMeta(path: string): Promise<RouteMeta | null> {
        try {
            const res = await fetchApi(
                new Request(`${apiOrigin}/api/meta?path=${encodeURIComponent(path)}`, {
                    signal: AbortSignal.timeout(META_TIMEOUT_MS),
                }),
            )
            if (!res.ok) throw new Error(`status ${res.status}`)
            const meta = (await res.json()) as RouteMeta
            rememberMeta(path, meta)
            return meta
        } catch (error) {
            console.error(`[web] meta lookup failed for ${path}:`, error)
            return null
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

    app.all('/api/*', async (c) => {
        const url = new URL(c.req.url)
        // The timer only covers the wait for the API to start answering; it is cleared
        // before the body is streamed so a long download is not cut off halfway.
        const timeout = new AbortController()
        const timer = setTimeout(() => timeout.abort(), API_TIMEOUT_MS)

        try {
            return await proxy(`${apiOrigin}${url.pathname}${url.search}`, {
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
    })

    // Hono's core static middleware with Bun's file reader, which is all `hono/bun`'s adapter
    // does. The adapter itself is not used: Bun 1.3.6 (pinned) bundles it into a function that
    // calls itself, and every static file answered 500 (serve.bundle.test.ts).
    const staticFiles = serveStatic({
        root: './dist',
        join,
        getContent: async (path) => {
            const file = Bun.file(path)
            return (await file.exists()) ? file : null
        },
        isDir: async (path) => (await stat(path).catch(() => null))?.isDirectory() ?? false,
        onFound: (_path, c) => {
            if (c.req.path.startsWith('/assets/')) {
                c.header('Cache-Control', 'public, max-age=31536000, immutable')
            }
        },
    })

    app.use('*', (c, next) => {
        if (/\.[a-z0-9]+$/i.test(new URL(c.req.url).pathname)) return staticFiles(c, next)
        return next()
    })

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
        const cached = metaCache.get(path)
        const isFresh = cached !== undefined && Date.now() - cached.fetchedAt < META_FRESH_MS
        const meta = isFresh ? cached.meta : ((await fetchMeta(path)) ?? cached?.meta)
        const { status, headers, redirect } = metaResponse(meta)

        if (redirect) return c.redirect(redirect, 301)

        for (const [name, value] of Object.entries(headers)) c.header(name, value)
        return c.html(render(meta ?? unavailableMeta(path)), status)
    })

    return app
}
