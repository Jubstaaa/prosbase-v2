import type { JsonLdNode, RouteMeta } from '@prosbase/shared'
import { getChampionSplash, getPlayerHeroImage } from '../src/lib/images.ts'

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

// The shell sits out of flow and behind #root: until React paints it is all there is to see, and
// once React's opaque layout covers it nothing moves when it goes. body gets its own stacking
// context so the z-index:-1 shell paints above body's background, whichever element carries it.
const SHELL_STYLE =
    '<style>body{isolation:isolate}#pb-shell{position:absolute;top:0;left:0;width:100%;z-index:-1}.pb-shell-body{max-width:64rem;margin:0 auto;padding:4rem 1.5rem;color:#fafafa;font-family:ui-sans-serif,system-ui,sans-serif}#pb-shell h1{font-size:1.75rem;font-weight:800;line-height:1.3;margin:0 0 .75rem}#pb-shell p{font-size:.9375rem;line-height:1.7;color:rgba(250,250,250,.6);margin:0 0 1.5rem;max-width:48rem}#pb-shell nav{display:flex;flex-wrap:wrap;gap:.5rem 1.25rem;font-size:.8125rem}#pb-shell a{color:rgba(250,250,250,.5);text-decoration:none}.pb-shell-photo{display:block;width:100%;max-width:22rem;height:260px;object-fit:cover;object-position:top;border-radius:28px;margin:0 0 1.5rem}.pb-shell-splash{display:block;width:100%;height:400px;object-fit:cover;opacity:.4}</style>'

interface HeroImage {
    url: string
    className: 'pb-shell-photo' | 'pb-shell-splash'
    width: number
    height: number
}

// The page's largest image. Without the preload it is found only after the JS bundle, the route
// chunk and the API request have all loaded, the slowest step of the page's LCP. The shell also
// paints it straight from the HTML, at least as large as the copy React renders later, so the
// LCP is when the shell's copy paints rather than when React's does.
function heroImage(m: RouteMeta): HeroImage | null {
    if (m.playerPhoto) return { url: getPlayerHeroImage(m.playerPhoto), className: 'pb-shell-photo', width: 352, height: 260 }
    if (m.championId) return { url: getChampionSplash(m.championId), className: 'pb-shell-splash', width: 1280, height: 400 }
    return null
}

export function escapeHtml(value: string): string {
    return Bun.escapeHTML(value)
}

const JSON_LD_ESCAPES: Record<string, string> = {
    '<': '\\u003c',
    '\u2028': '\\u2028',
    '\u2029': '\\u2029',
}

function escapeJsonLd(value: string): string {
    return value.replace(/[<\u2028\u2029]/g, (char) => JSON_LD_ESCAPES[char] ?? char)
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

export function injectHead(html: string, m: RouteMeta): string {
    const hero = heroImage(m)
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
        hero ? `<link rel="preload" as="image" href="${escapeHtml(hero.url)}" fetchpriority="high" referrerpolicy="no-referrer">` : '',
        m.h1 ? SHELL_STYLE : '',
        jsonLdTags(m.jsonLd),
    ]
        .filter(Boolean)
        .join('\n    ')

    return html.replace(/<title>.*?<\/title>/is, '').replace('</head>', () => `    ${tags}\n</head>`)
}

// Crawlers and social bots get real text in the first response instead of an empty div, and
// users see it while JS is still loading. It is rendered next to #root rather than inside it:
// createRoot() empties #root at once, and Chrome drops an LCP candidate whose node is gone
// before its paint is presented, so the LCP fell to React's later, smaller elements. The app
// removes the shell after React's first frame (src/lib/server-shell.ts, called from src/app.tsx).
export function injectShell(html: string, m: RouteMeta): string {
    if (!m.h1) return html

    const nav = SHELL_NAV.map((item) => `<a href="${item.href}">${escapeHtml(item.label)}</a>`).join('')
    const hero = heroImage(m)
    const heroTag = hero
        ? `<img class="${hero.className}" src="${escapeHtml(hero.url)}" alt="" width="${hero.width}" height="${hero.height}" fetchpriority="high" referrerpolicy="no-referrer">`
        : ''

    const shell = [
        '<div id="pb-shell">',
        hero?.className === 'pb-shell-splash' ? heroTag : '',
        '<div class="pb-shell-body">',
        hero?.className === 'pb-shell-photo' ? heroTag : '',
        `<h1>${escapeHtml(m.h1)}</h1>`,
        m.intro ? `<p>${escapeHtml(m.intro)}</p>` : '',
        `<nav aria-label="Prosbase sections">${nav}</nav>`,
        '</div></div>',
    ]
        .filter(Boolean)
        .join('')

    return html.replace('<div id="root"></div>', () => `${shell}<div id="root"></div>`)
}

// Strips the retired /lol prefix and any trailing slash in one pass, so a URL
// carrying both never costs more than a single redirect hop. Slash runs (and the
// backslashes browsers read as slashes) are collapsed first: a Location that
// starts with `//` is a protocol-relative URL pointing at another host.
export function canonicalPath(pathname: string): string {
    return (
        pathname
            .replace(/[\\/]+/g, '/')
            .replace(/^\/lol(?=\/|$)/, '')
            .replace(/\/$/, '') || '/'
    )
}

export interface MetaResponse {
    status: 200 | 301 | 404 | 410 | 503
    headers: Record<string, string>
    redirect?: string
}

export function metaResponse(meta: RouteMeta | undefined): MetaResponse {
    if (!meta) {
        return { status: 503, headers: { 'Cache-Control': 'no-store', 'Retry-After': '120' } }
    }

    if (meta.status === 301 && meta.redirect) {
        return { status: 301, headers: {}, redirect: meta.redirect }
    }

    if (meta.status === 404 || meta.status === 410) {
        return { status: meta.status, headers: { 'Cache-Control': 'public, max-age=0, s-maxage=60' } }
    }

    // Cloudflare ignores s-maxage for HTML unless a Cache Rule opts the document in,
    // and it honours CDN-Cache-Control ahead of Cache-Control. Sending both means a
    // Cache Rule flips edge caching on without another deploy.
    return {
        status: 200,
        headers: {
            'Cache-Control': 'public, max-age=0, s-maxage=300, stale-while-revalidate=60',
            'CDN-Cache-Control': 'public, s-maxage=300, stale-while-revalidate=60',
        },
    }
}
