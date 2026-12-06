import type { RouteMeta } from '@prosbase/shared/api'
import type { Logger } from '@prosbase/shared/logger'
import type { Context, MiddlewareHandler } from 'hono'

import { Hono } from 'hono'
import { serveStatic } from 'hono/bun'
import { proxy } from 'hono/proxy'
import { secureHeaders } from 'hono/secure-headers'
import { LRUCache } from 'lru-cache'

import {
    canonicalPath,
    injectHead,
    injectShell,
    metaResponse,
} from './app.utils.ts'

const META_TIMEOUT_MS = 5000
const META_CACHE_LIMIT = 5000
const META_FRESH_MS = 60_000
const API_TIMEOUT_MS = 30_000

const SELF_HOSTED_ICONS =
    /^\/(?:ranks|runes|regions|champions|classes|system)\//

export interface AppOptions {
    apiOrigin: string
    fetchApi?: (request: Request) => Promise<Response>
    indexHtml: string
    logger: Pick<Logger, 'error'>
    siteUrl: string
}

type FetchApi = (request: Request) => Promise<Response>

class UncachedMeta extends Error {
    constructor(readonly meta: RouteMeta) {
        super(`meta status ${meta.status}`)
    }
}

export function createApp({
    apiOrigin,
    fetchApi = fetch,
    indexHtml,
    logger,
    siteUrl,
}: AppOptions): Hono {
    const canonicalHost = URL.canParse(siteUrl)
        ? new URL(siteUrl).host.toLowerCase()
        : 'prosbase.com'

    const metaCache = createMetaCache(apiOrigin, fetchApi)
    const proxyToApi = createApiProxy(apiOrigin, fetchApi, logger)

    function render(m: RouteMeta): string {
        return injectShell(injectHead(indexHtml, m), m)
    }

    async function lookupMeta(path: string): Promise<RouteMeta | undefined> {
        try {
            return await metaCache.fetch(path)
        } catch (error) {
            if (error instanceof UncachedMeta) return error.meta
            logger.error({ err: error, path }, 'meta lookup failed')
            return metaCache.get(path, { allowStale: true })
        }
    }

    const app = new Hono()

    app.use(
        '*',
        secureHeaders({
            crossOriginOpenerPolicy: false,
            crossOriginResourcePolicy: false,
            referrerPolicy: 'strict-origin-when-cross-origin',
            strictTransportSecurity: 'max-age=31536000; includeSubDomains',
            xDnsPrefetchControl: false,
            xFrameOptions: 'SAMEORIGIN',
        })
    )

    app.use('*', async (c, next) => {
        const host = (c.req.header('host') ?? '').toLowerCase().split(':')[0]
        if (
            !host ||
            host === canonicalHost ||
            !host.endsWith(`.${canonicalHost}`)
        )
            return next()

        const url = new URL(c.req.url)
        const path = url.pathname.startsWith('/api/')
            ? url.pathname
            : canonicalPath(url.pathname)
        return c.redirect(`${siteUrl}${path}${url.search}`, 301)
    })

    app.get('/lol', c => c.redirect('/', 301))
    app.get('/lol/*', c => {
        const url = new URL(c.req.url)
        return c.redirect(`${canonicalPath(url.pathname)}${url.search}`, 301)
    })

    app.all('/api/*', c => proxyToApi(c, new URL(c.req.url).pathname))

    app.get('/sitemap.xml', c => proxyToApi(c, '/api/sitemap.xml'))
    app.get('/sitemaps/:file{[a-z0-9-]+\\.xml}', c =>
        proxyToApi(c, `/api/sitemaps/${c.req.param('file')}`)
    )

    app.use('*', createFilesOnly())

    app.all('/assets/*', c => c.notFound())

    app.use('*', async (c, next) => {
        const url = new URL(c.req.url)
        if (
            (url.pathname.length > 1 && url.pathname.endsWith('/')) ||
            url.pathname.includes('//')
        ) {
            return c.redirect(
                `${canonicalPath(url.pathname)}${url.search}`,
                301
            )
        }
        return next()
    })

    app.get('*', async c => {
        const path = c.req.path
        const meta = await lookupMeta(path)
        const { headers, redirect, status } = metaResponse(meta)

        if (redirect)
            return c.redirect(`${redirect}${new URL(c.req.url).search}`, 301)

        for (const [name, value] of Object.entries(headers))
            c.header(name, value)
        return c.html(render(meta ?? unavailableMeta(siteUrl, path)), status)
    })

    return app
}

function createApiProxy(
    apiOrigin: string,
    fetchApi: FetchApi,
    logger: Pick<Logger, 'error'>
) {
    return async (c: Context, pathname: string) => {
        const url = new URL(c.req.url)

        const timeout = new AbortController()
        const timer = setTimeout(() => {
            timeout.abort()
        }, API_TIMEOUT_MS)

        try {
            return await proxy(`${apiOrigin}${pathname}${url.search}`, {
                customFetch: fetchApi,
                raw: c.req.raw,
                signal: AbortSignal.any([c.req.raw.signal, timeout.signal]),
            })
        } catch (error) {
            logger.error(
                { err: error, method: c.req.method, path: url.pathname },
                'API proxy failed'
            )
            return c.json({ error: 'Upstream unavailable' }, 502)
        } finally {
            clearTimeout(timer)
        }
    }
}

function createFilesOnly(): MiddlewareHandler {
    // eslint-disable-next-line @typescript-eslint/no-deprecated -- @hono/bun is the replacement and is not a dependency yet
    const staticFiles = serveStatic({
        onFound: (_path, c) => {
            if (c.req.path.startsWith('/assets/')) {
                c.header('Cache-Control', 'public, max-age=31536000, immutable')
            } else if (SELF_HOSTED_ICONS.test(c.req.path)) {
                c.header(
                    'Cache-Control',
                    'public, max-age=604800, stale-while-revalidate=86400'
                )
            }
        },
        root: './dist',
    })

    return (c, next) => {
        if (/\.[a-z0-9]+$/i.test(new URL(c.req.url).pathname))
            return staticFiles(c, next)
        return next()
    }
}

function createMetaCache(apiOrigin: string, fetchApi: FetchApi) {
    return new LRUCache<string, RouteMeta>({
        fetchMethod: async (path, _stale, { signal }) => {
            const res = await fetchApi(
                new Request(
                    `${apiOrigin}/api/meta?path=${encodeURIComponent(path)}`,
                    {
                        signal: AbortSignal.any([
                            signal,
                            AbortSignal.timeout(META_TIMEOUT_MS),
                        ]),
                    }
                )
            )
            if (!res.ok) throw new Error(`status ${res.status}`)
            const meta = (await res.json()) as RouteMeta
            if (meta.status && meta.status !== 200) throw new UncachedMeta(meta)
            return meta
        },
        max: META_CACHE_LIMIT,
        noDeleteOnFetchRejection: true,
        noDeleteOnStaleGet: true,
        ttl: META_FRESH_MS,
    })
}

function unavailableMeta(siteUrl: string, path: string): RouteMeta {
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
