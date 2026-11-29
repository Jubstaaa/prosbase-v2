import type { JsonLdNode, RouteMeta } from '@prosbase/shared/api'

import { getChampionSplash, getPlayerHeroImage } from '../src/lib/images.ts'

const SHELL_NAV = [
    { href: '/esports', label: 'Esports' },
    { href: '/probuilds', label: 'Pro Builds' },
    { href: '/pros', label: 'Pro Players' },
    { href: '/teams', label: 'Teams' },
    { href: '/leagues', label: 'Leagues' },
    { href: '/champions', label: 'Champions' },
    { href: '/streams', label: 'Streams' },
    { href: '/live', label: 'Live Games' },
    { href: '/pentakills', label: 'Pentakills' },
]

const SHELL_STYLE =
    '<style>body{isolation:isolate}#pb-shell{position:absolute;top:0;left:0;width:100%;z-index:-1}.pb-shell-body{max-width:64rem;margin:0 auto;padding:4rem 1.5rem;color:#fafafa;font-family:ui-sans-serif,system-ui,sans-serif}#pb-shell h1{font-size:1.75rem;font-weight:800;line-height:1.3;margin:0 0 .75rem}#pb-shell p{font-size:.9375rem;line-height:1.7;color:rgba(250,250,250,.6);margin:0 0 1.5rem;max-width:48rem}#pb-shell nav{display:flex;flex-wrap:wrap;gap:.5rem 1.25rem;font-size:.8125rem}#pb-shell a{color:rgba(250,250,250,.5);text-decoration:none}.pb-shell-photo{display:block;width:100%;max-width:22rem;height:260px;object-fit:cover;object-position:top;border-radius:28px;margin:0 0 1.5rem}.pb-shell-splash{display:block;width:100%;height:400px;object-fit:cover;opacity:.4}</style>'

interface HeroImage {
    className: 'pb-shell-photo' | 'pb-shell-splash'
    height: number
    url: string
    width: number
}

export function escapeHtml(value: string): string {
    return Bun.escapeHTML(value)
}

function heroImage(m: RouteMeta): HeroImage | null {
    if (m.playerPhoto)
        return {
            className: 'pb-shell-photo',
            height: 260,
            url: getPlayerHeroImage(m.playerPhoto),
            width: 352,
        }
    if (m.championId)
        return {
            className: 'pb-shell-splash',
            height: 400,
            url: getChampionSplash(m.championId),
            width: 1280,
        }
    return null
}

const JSON_LD_ESCAPES: Record<string, string> = {
    '\u2028': '\\u2028',
    '\u2029': '\\u2029',
    '<': '\\u003c',
}

export interface MetaResponse {
    headers: Record<string, string>
    redirect?: string
    status: 200 | 301 | 404 | 410 | 503
}

export function canonicalPath(pathname: string): string {
    return (
        pathname
            .replaceAll(/[\\/]+/g, '/')
            .replace(/^\/lol(?=\/|$)/, '')
            .replace(/\/$/, '') || '/'
    )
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
        hero
            ? `<link rel="preload" as="image" href="${escapeHtml(hero.url)}" fetchpriority="high" referrerpolicy="no-referrer">`
            : '',
        m.h1 ? SHELL_STYLE : '',
        jsonLdTags(m.jsonLd),
    ]
        .filter(Boolean)
        .join('\n    ')

    return html
        .replace(/<title>.*?<\/title>/is, '')
        .replace('</head>', () => `    ${tags}\n</head>`)
}

export function injectShell(html: string, m: RouteMeta): string {
    if (!m.h1) return html

    const nav = SHELL_NAV.map(
        item => `<a href="${item.href}">${escapeHtml(item.label)}</a>`
    ).join('')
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

    return html.replace(
        '<div id="root"></div>',
        () => `${shell}<div id="root"></div>`
    )
}

export function metaResponse(meta: RouteMeta | undefined): MetaResponse {
    if (!meta) {
        return {
            headers: { 'Cache-Control': 'no-store', 'Retry-After': '120' },
            status: 503,
        }
    }

    if (meta.status === 301 && meta.redirect) {
        return { headers: {}, redirect: meta.redirect, status: 301 }
    }

    if (meta.status === 404 || meta.status === 410) {
        return {
            headers: { 'Cache-Control': 'public, max-age=0, s-maxage=60' },
            status: meta.status,
        }
    }

    return {
        headers: {
            'Cache-Control':
                'public, max-age=0, s-maxage=300, stale-while-revalidate=60',
            'CDN-Cache-Control':
                'public, s-maxage=300, stale-while-revalidate=60',
        },
        status: 200,
    }
}

function escapeJsonLd(value: string): string {
    return value.replaceAll(
        /[<\u2028\u2029]/g,
        char => JSON_LD_ESCAPES[char] ?? char
    )
}

function jsonLdTags(nodes: JsonLdNode[] | undefined): string {
    if (!nodes?.length) return ''
    return nodes
        .map(node => {
            const payload = JSON.stringify({
                '@context': 'https://schema.org',
                ...node,
            })
            return `<script type="application/ld+json">${escapeJsonLd(payload)}</script>`
        })
        .join('\n    ')
}
