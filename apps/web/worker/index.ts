interface RouteMeta {
    title: string
    description: string
    canonical: string
    ogImage: string
    ogType: string
    noindex?: boolean
}

interface Env {
    META_API_BASE: string
    SITE_URL: string
}

const PASSTHROUGH = /\.(js|mjs|css|png|jpe?g|gif|svg|ico|webp|woff2?|ttf|eot|map|xml|txt|json)$/i

function escapeHtml(value: string): string {
    return value
        .replaceAll('&', '&amp;')
        .replaceAll('<', '&lt;')
        .replaceAll('>', '&gt;')
        .replaceAll('"', '&quot;')
}

class HeadInjector {
    constructor(private readonly meta: RouteMeta) {}

    element(element: Element) {
        const m = this.meta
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
            `<meta name="twitter:card" content="summary_large_image">`,
            `<meta name="twitter:title" content="${escapeHtml(m.title)}">`,
            `<meta name="twitter:description" content="${escapeHtml(m.description)}">`,
            `<meta name="twitter:image" content="${escapeHtml(m.ogImage)}">`,
        ].filter(Boolean).join('')
        element.append(tags, { html: true })
    }
}

class TitleStripper {
    element(element: Element) {
        element.remove()
    }
}

export default {
    async fetch(request: Request, env: Env): Promise<Response> {
        const url = new URL(request.url)
        const originResponse = await fetch(request)

        if (request.method !== 'GET' || url.pathname.startsWith('/api/') || PASSTHROUGH.test(url.pathname)) {
            return originResponse
        }

        const contentType = originResponse.headers.get('content-type') ?? ''
        if (!contentType.includes('text/html')) return originResponse

        try {
            const metaRes = await fetch(`${env.META_API_BASE}/meta?path=${encodeURIComponent(url.pathname)}`)
            if (!metaRes.ok) return originResponse
            const meta = (await metaRes.json()) as RouteMeta

            return new HTMLRewriter()
                .on('head > title', new TitleStripper())
                .on('head', new HeadInjector(meta))
                .transform(originResponse)
        } catch {
            return originResponse
        }
    },
}
