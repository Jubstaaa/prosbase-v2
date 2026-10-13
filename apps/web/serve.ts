import { Hono } from 'hono'
import { serveStatic } from 'hono/bun'
import type { JsonLdNode, RouteMeta } from '@prosbase/types'

const API_ORIGIN = (process.env.API_ORIGIN ?? 'http://api:3001').replace(/\/+$/, '')
// `||` not `??`: docker-compose passes SITE_URL through as an empty string when
// it is absent from .env, and an empty string must still fall back.
const SITE_URL = (process.env.SITE_URL || 'https://prosbase.com').replace(/\/+$/, '')
const CANONICAL_HOST = URL.canParse(SITE_URL) ? new URL(SITE_URL).host.toLowerCase() : 'prosbase.com'
const PORT = Number(process.env.PORT ?? 80)
// 3s was cutting off cold reads that finish in ~3.2s and serving them as 503s, which for a
// crawler means the page does not get indexed at all. Waiting a little longer beats that.
const META_TIMEOUT_MS = 5000
const STALE_META_LIMIT = 5000

const indexHtml = await Bun.file(`${import.meta.dir}/dist/index.html`).text()

// Last known-good meta per path. When /api/meta is unreachable we replay this
// instead of an empty shell, so a backend blip never becomes an indexable
// "Failed to load data" page.
const staleMeta = new Map<string, RouteMeta>()

const SHELL_NAV = [
    { label: 'Esports', href: '/esports' },
    { label: 'Pro Builds', href: '/probuilds' },
    { label: 'Pro Players', href: '/pros' },
    { label: 'Teams', href: '/teams' },
    { label: 'Leagues', href: '/leagues' },
    { label: 'Champions', href: '/champions' },
    { label: 'Streams', href: '/streams' },
    { label: 'Live Games', href: '/live' },
    { label: 'Pentakills', href: '/pentakills' },
]

const SHELL_STYLE = '<style>#pb-shell{max-width:64rem;margin:0 auto;padding:4rem 1.5rem;color:#fafafa;font-family:Inter,system-ui,sans-serif}#pb-shell h1{font-size:1.75rem;font-weight:800;line-height:1.3;margin:0 0 .75rem}#pb-shell p{font-size:.9375rem;line-height:1.7;color:rgba(250,250,250,.6);margin:0 0 1.5rem;max-width:48rem}#pb-shell nav{display:flex;flex-wrap:wrap;gap:.5rem 1.25rem;font-size:.8125rem}#pb-shell a{color:rgba(250,250,250,.5);text-decoration:none}</style>'

function escapeHtml(value: string): string {
    return value
        .replaceAll('&', '&amp;')
        .replaceAll('<', '&lt;')
        .replaceAll('>', '&gt;')
        .replaceAll('"', '&quot;')
}

const JSON_LD_ESCAPES: Record<string, string> = {
    '<': '\\u003c',
    '\u2028': '\\u2028',
    '\u2029': '\\u2029',
}

function escapeJsonLd(value: string): string {
    return value.replace(/[<\u2028\u2029]/g, char => JSON_LD_ESCAPES[char] ?? char)
}

function jsonLdTags(nodes: JsonLdNode[] | undefined): string {
    if (!nodes?.length) return ''
    return nodes
        .map((node) => {
            const payload = JSON.stringify({ '@context': 'https://schema.org', ...node })
            return `<script type="application/ld+json">${escapeJsonLd(payload)}</script>`
        })
        .join('\n    ')
}

function injectHead(html: string, m: RouteMeta): string {
    const tags = [
        `<title>${escapeHtml(m.title)}</title>`,
        `<meta name="description" content="${escapeHtml(m.description)}">`,
        `<link rel="canonical" href="${escapeHtml(m.canonical)}">`,
        m.noindex
            ? '<meta name="robots" content="noindex, follow">'
            : '<meta name="robots" content="index, follow, max-image-preview:large">',
        '<meta property="og:site_name" content="Prosbase">',
        `<meta property="og:title" content="${escapeHtml(m.title)}">`,
        `<meta property="og:description" content="${escapeHtml(m.description)}">`,
        `<meta property="og:image" content="${escapeHtml(m.ogImage)}">`,
        `<meta property="og:type" content="${escapeHtml(m.ogType)}">`,
        `<meta property="og:url" content="${escapeHtml(m.canonical)}">`,
        '<meta name="twitter:card" content="summary_large_image">',
        `<meta name="twitter:title" content="${escapeHtml(m.title)}">`,
        `<meta name="twitter:description" content="${escapeHtml(m.description)}">`,
        `<meta name="twitter:image" content="${escapeHtml(m.ogImage)}">`,
        m.h1 ? SHELL_STYLE : '',
        jsonLdTags(m.jsonLd),
    ].filter(Boolean).join('\n    ')

    return html
        .replace(/<title>.*?<\/title>/is, '')
        .replace('</head>', `    ${tags}\n</head>`)
}

// Rendered inside #root so crawlers and social bots get real text in the first
// response instead of an empty div. createRoot() drops these children on
// hydration, so users only ever see it while JS is still loading.
function injectShell(html: string, m: RouteMeta): string {
    if (!m.h1) return html

    const nav = SHELL_NAV
        .map(item => `<a href="${item.href}">${escapeHtml(item.label)}</a>`)
        .join('')

    const shell = [
        '<div id="pb-shell">',
        `<h1>${escapeHtml(m.h1)}</h1>`,
        m.intro ? `<p>${escapeHtml(m.intro)}</p>` : '',
        `<nav aria-label="Prosbase sections">${nav}</nav>`,
        '</div>',
    ].filter(Boolean).join('')

    return html.replace('<div id="root"></div>', `<div id="root">${shell}</div>`)
}

function render(m: RouteMeta): string {
    return injectShell(injectHead(indexHtml, m), m)
}

function rememberMeta(path: string, meta: RouteMeta): void {
    if (meta.status && meta.status !== 200) return
    if (staleMeta.size >= STALE_META_LIMIT) {
        const oldest = staleMeta.keys().next().value
        if (oldest !== undefined) staleMeta.delete(oldest)
    }
    staleMeta.set(path, meta)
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

// Strips the retired /lol prefix and any trailing slash in one pass, so a URL
// carrying both never costs more than a single redirect hop.
function canonicalPath(pathname: string): string {
    return pathname.replace(/^\/lol(?=\/|$)/, '').replace(/\/+$/, '') || '/'
}

const app = new Hono()

// Cloudflare forwards the original Host, so retired hostnames (beta., www.)
// arrive here under their own name and would otherwise serve the whole site as
// a duplicate. 301 them onto the apex. Only *.prosbase.com is rewritten —
// localhost and raw container IPs must keep working for health checks.
app.use('*', (c, next) => {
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

// Collapse trailing slashes so /pros/ and /pros can never both be indexed.
app.use('*', (c, next) => {
    const url = new URL(c.req.url)
    if (url.pathname.length > 1 && url.pathname.endsWith('/')) {
        return c.redirect(`${canonicalPath(url.pathname)}${url.search}`, 301)
    }
    return next()
})

app.get('*', async (c) => {
    const path = c.req.path
    const meta = await fetchMeta(path) ?? staleMeta.get(path)

    if (!meta) {
        c.header('Cache-Control', 'no-store')
        c.header('Retry-After', '120')
        return c.html(render(unavailableMeta(path)), 503)
    }

    if (meta.status === 301 && meta.redirect) {
        return c.redirect(meta.redirect, 301)
    }

    if (meta.status === 404 || meta.status === 410) {
        c.header('Cache-Control', 'public, max-age=0, s-maxage=60')
        return c.html(render(meta), meta.status)
    }

    if (meta.status === 503) {
        c.header('Cache-Control', 'no-store')
        c.header('Retry-After', '120')
        return c.html(render(meta), 503)
    }

    // Cloudflare ignores s-maxage for HTML unless a Cache Rule opts the document in,
    // and it honours CDN-Cache-Control ahead of Cache-Control. Sending both means a
    // Cache Rule flips edge caching on without another deploy.
    c.header('Cache-Control', 'public, max-age=0, s-maxage=300, stale-while-revalidate=60')
    c.header('CDN-Cache-Control', 'public, s-maxage=300, stale-while-revalidate=60')
    return c.html(render(meta))
})

export default {
    port: PORT,
    fetch: app.fetch,
}
