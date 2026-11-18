import { Hono } from 'hono'
import { serveStatic } from 'hono/bun'
import type { RouteMeta } from '@prosbase/types'
import { canonicalPath, injectHead, injectShell, metaResponse } from './serve.utils.ts'

const API_ORIGIN = (process.env.API_ORIGIN ?? 'http://api:3001').replace(/\/+$/, '')
// `||` not `??`: docker-compose passes SITE_URL through as an empty string when
// it is absent from .env, and an empty string must still fall back.
const SITE_URL = (process.env.SITE_URL || 'https://prosbase.com').replace(/\/+$/, '')
const CANONICAL_HOST = URL.canParse(SITE_URL) ? new URL(SITE_URL).host.toLowerCase() : 'prosbase.com'
const PORT = Number(process.env.PORT ?? 80)
// 3s was cutting off cold reads that finish in ~3.2s and serving them as 503s, which for a
// crawler means the page does not get indexed at all. Waiting a little longer beats that.
const META_TIMEOUT_MS = 5000
const META_CACHE_LIMIT = 5000
const META_FRESH_MS = 60_000

const indexHtml = await Bun.file(`${import.meta.dir}/dist/index.html`).text()

interface CachedMeta {
    meta: RouteMeta
    fetchedAt: number
}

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
        const res = await fetch(`${API_ORIGIN}/api/meta?path=${encodeURIComponent(path)}`, {
            signal: AbortSignal.timeout(META_TIMEOUT_MS),
        })
        if (!res.ok) return null
        const meta = await res.json() as RouteMeta
        rememberMeta(path, meta)
        return meta
    } catch {
        return null
    }
}

function unavailableMeta(path: string): RouteMeta {
    return {
        title: 'Prosbase — Temporarily Unavailable',
        description: 'Prosbase data is temporarily unavailable. Please try again shortly.',
        canonical: `${SITE_URL}${path}`,
        ogImage: `${SITE_URL}/og/default.png`,
        ogType: 'website',
        noindex: true,
        h1: 'Temporarily Unavailable',
        intro: 'Live data is temporarily unavailable. Please try again in a few moments.',
    }
}

const app = new Hono()

// Cloudflare forwards the original Host, so retired hostnames (beta., www.)
// arrive here under their own name and would otherwise serve the whole site as
// a duplicate. 301 them onto the apex. Only *.prosbase.com is rewritten —
// localhost and raw container IPs must keep working for health checks.
app.use('*', async (c, next) => {
    const host = (c.req.header('host') ?? '').toLowerCase().split(':')[0]
    if (!host || host === CANONICAL_HOST || !host.endsWith(`.${CANONICAL_HOST}`)) return next()

    const url = new URL(c.req.url)
    const path = url.pathname.startsWith('/api/') ? url.pathname : canonicalPath(url.pathname)
    return c.redirect(`${SITE_URL}${path}${url.search}`, 301)
})

app.get('/lol', (c) => c.redirect('/', 301))
app.get('/lol/*', (c) => {
    const url = new URL(c.req.url)
    return c.redirect(`${canonicalPath(url.pathname)}${url.search}`, 301)
})

app.all('/api/*', (c) => {
    const url = new URL(c.req.url)
    return fetch(new Request(`${API_ORIGIN}${url.pathname}${url.search}`, c.req.raw))
})

const staticFiles = serveStatic({
    root: './dist',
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
    const meta = isFresh ? cached.meta : await fetchMeta(path) ?? cached?.meta
    const { status, headers, redirect } = metaResponse(meta)

    if (redirect) return c.redirect(redirect, 301)

    for (const [name, value] of Object.entries(headers)) c.header(name, value)
    return c.html(render(meta ?? unavailableMeta(path)), status)
})

export default {
    port: PORT,
    fetch: app.fetch,
}
