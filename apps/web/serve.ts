import { Hono } from 'hono'
import { serveStatic } from 'hono/bun'

interface RouteMeta {
    title: string
    description: string
    canonical: string
    ogImage: string
    ogType: string
    noindex?: boolean
}

const API_ORIGIN = (process.env.API_ORIGIN ?? 'http://api:3001').replace(/\/+$/, '')
const PORT = Number(process.env.PORT ?? 80)

const indexHtml = await Bun.file(`${import.meta.dir}/dist/index.html`).text()

function escapeHtml(value: string): string {
    return value
        .replaceAll('&', '&amp;')
        .replaceAll('<', '&lt;')
        .replaceAll('>', '&gt;')
        .replaceAll('"', '&quot;')
}

function injectMeta(html: string, m: RouteMeta): string {
    const tags = [
        `<title>${escapeHtml(m.title)}</title>`,
        `<meta name="description" content="${escapeHtml(m.description)}">`,
        `<link rel="canonical" href="${escapeHtml(m.canonical)}">`,
        m.noindex ? '<meta name="robots" content="noindex">' : '',
        `<meta property="og:title" content="${escapeHtml(m.title)}">`,
        `<meta property="og:description" content="${escapeHtml(m.description)}">`,
        `<meta property="og:image" content="${escapeHtml(m.ogImage)}">`,
        `<meta property="og:type" content="${escapeHtml(m.ogType)}">`,
        `<meta property="og:url" content="${escapeHtml(m.canonical)}">`,
        '<meta name="twitter:card" content="summary_large_image">',
        `<meta name="twitter:title" content="${escapeHtml(m.title)}">`,
        `<meta name="twitter:description" content="${escapeHtml(m.description)}">`,
        `<meta name="twitter:image" content="${escapeHtml(m.ogImage)}">`,
    ].filter(Boolean).join('\n    ')

    return html
        .replace(/<title>.*?<\/title>/is, '')
        .replace('</head>', `    ${tags}\n</head>`)
}

async function fetchMeta(path: string): Promise<RouteMeta | null> {
    try {
        const res = await fetch(`${API_ORIGIN}/api/meta?path=${encodeURIComponent(path)}`, {
            signal: AbortSignal.timeout(2000),
        })
        return res.ok ? await res.json() as RouteMeta : null
    } catch {
        return null
    }
}

const app = new Hono()

app.get('/lol', (c) => c.redirect('/', 301))
app.get('/lol/*', (c) => c.redirect(c.req.path.replace(/^\/lol/, '') || '/', 301))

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

app.get('*', async (c) => {
    const meta = await fetchMeta(c.req.path)
    c.header('Cache-Control', 'public, max-age=0, s-maxage=300, stale-while-revalidate=60')
    return c.html(meta ? injectMeta(indexHtml, meta) : indexHtml)
})

export default {
    port: PORT,
    fetch: app.fetch,
}
