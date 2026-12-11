import type { Logger } from '@prosbase/shared/logger'
import type { Context, MiddlewareHandler } from 'hono'
import type { RequestHandler, ServerBuild } from 'react-router'

import { Hono } from 'hono'
import { serveStatic } from 'hono/bun'
import { proxy } from 'hono/proxy'
import { secureHeaders } from 'hono/secure-headers'

import { canonicalPath } from './app.utils.ts'

const API_TIMEOUT_MS = 30_000

const SELF_HOSTED_ICONS =
    /^\/(?:ranks|runes|regions|champions|classes|system)\//

export interface AppOptions {
    apiOrigin: string
    fetchApi?: (request: Request) => Promise<Response>
    handleDocument: RequestHandler
    logger: Pick<Logger, 'error'>
    siteUrl: string
    staticRoot?: string
}

type FetchApi = (request: Request) => Promise<Response>

export function createApp({
    apiOrigin,
    fetchApi = fetch,
    handleDocument,
    logger,
    siteUrl,
    staticRoot = './build/client',
}: AppOptions): Hono {
    const canonicalHost = URL.canParse(siteUrl)
        ? new URL(siteUrl).host.toLowerCase()
        : 'prosbase.com'

    const proxyToApi = createApiProxy(apiOrigin, fetchApi, logger)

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

    app.use('*', createFilesOnly(staticRoot))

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

    app.all('*', c => handleDocument(c.req.raw))

    return app
}

export function withErrorLogging(
    build: ServerBuild,
    logger: Pick<Logger, 'error'>
): ServerBuild {
    return {
        ...build,
        entry: {
            ...build.entry,
            module: {
                ...build.entry.module,
                handleError: (error, { request }) => {
                    if (request.signal.aborted) return
                    logger.error(
                        { err: error, path: new URL(request.url).pathname },
                        'Server render failed'
                    )
                },
            },
        },
    }
}

function createApiProxy(
    apiOrigin: string,
    fetchApi: FetchApi,
    logger: Pick<Logger, 'error'>
) {
    const apiHost = new URL(apiOrigin).host

    return async (c: Context, pathname: string) => {
        const url = new URL(c.req.url)
        const headers = new Headers(c.req.raw.headers)
        headers.set('x-forwarded-host', headers.get('host') ?? url.host)
        headers.set('host', apiHost)

        const timeout = new AbortController()
        const timer = setTimeout(() => {
            timeout.abort()
        }, API_TIMEOUT_MS)

        try {
            return await proxy(`${apiOrigin}${pathname}${url.search}`, {
                customFetch: fetchApi,
                raw: new Request(c.req.raw, { headers }),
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

function createFilesOnly(root: string): MiddlewareHandler {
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
        root,
    })

    return (c, next) => {
        if (/\.[a-z0-9]+$/i.test(new URL(c.req.url).pathname))
            return staticFiles(c, next)
        return next()
    }
}
