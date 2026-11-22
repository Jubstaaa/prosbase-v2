import { describe, expect, test } from 'bun:test'
import type { RouteMeta } from '@prosbase/shared'

import { canonicalPath, escapeHtml, injectHead, injectShell, metaResponse } from './app.utils.ts'

const HTML = '<html><head><title>Old</title></head><body><div id="root"></div></body></html>'

const META: RouteMeta = {
    title: 'Faker',
    description: 'Pro player',
    canonical: 'https://prosbase.com/player/faker',
    ogImage: 'https://prosbase.com/og/default.png',
    ogType: 'profile',
}

describe('canonicalPath', () => {
    test('never returns a protocol-relative path', () => {
        expect(canonicalPath('//evil.com/')).toBe('/evil.com')
        expect(canonicalPath('/lol//evil.com')).toBe('/evil.com')
        expect(canonicalPath('/\\evil.com/')).toBe('/evil.com')
        expect(canonicalPath('/lol/\\/evil.com')).toBe('/evil.com')
    })

    test('strips the retired /lol prefix and trailing slashes', () => {
        expect(canonicalPath('/lol/')).toBe('/')
        expect(canonicalPath('/lol')).toBe('/')
        expect(canonicalPath('/pros/')).toBe('/pros')
        expect(canonicalPath('/lol/pros/')).toBe('/pros')
    })

    test('leaves canonical paths alone', () => {
        expect(canonicalPath('/')).toBe('/')
        expect(canonicalPath('/player/faker')).toBe('/player/faker')
        expect(canonicalPath('/lolesports')).toBe('/lolesports')
    })
})

describe('escapeHtml', () => {
    test('escapes markup and attribute delimiters', () => {
        expect(escapeHtml('<a href="x">T&J</a>')).toBe('&lt;a href=&quot;x&quot;&gt;T&amp;J&lt;/a&gt;')
    })

    test('escapes single quotes too, so a value is safe in either attribute quoting', () => {
        expect(escapeHtml("Ki'Sa")).toBe('Ki&#x27;Sa')
    })
})

describe('injectHead', () => {
    test('replaces the title and escapes interpolated values', () => {
        const html = injectHead(HTML, { ...META, title: '"><script>alert(1)</script>' })

        expect(html).not.toContain('<title>Old</title>')
        expect(html).not.toContain('<script>alert(1)</script>')
        expect(html).toContain('<title>&quot;&gt;&lt;script&gt;alert(1)&lt;/script&gt;</title>')
        expect(html).toContain('<link rel="canonical" href="https://prosbase.com/player/faker">')
    })

    test('keeps replacement patterns in values literal', () => {
        const html = injectHead(HTML, { ...META, title: 'Win $& earn $$ and $` more' })

        expect(html).toContain('<title>Win $&amp; earn $$ and $` more</title>')
        expect(html.match(/<\/head>/g)).toHaveLength(1)
    })

    test('escapes JSON-LD so it cannot close its script tag', () => {
        const html = injectHead(HTML, { ...META, jsonLd: [{ '@type': 'Person', name: '</script><b>' }] })

        expect(html).toContain('"name":"\\u003c/script>\\u003cb>"')
    })

    test('preloads the player photo exactly as the hero image requests it', () => {
        const photo = 'https://static.wikia.nocookie.net/lolesports_gamepedia_en/images/5/5a/T1_Faker.png'
        const html = injectHead(HTML, { ...META, playerPhoto: photo })

        expect(html).toContain(
            `<link rel="preload" as="image" href="${photo}/revision/latest/scale-to-width-down/640" fetchpriority="high" referrerpolicy="no-referrer">`,
        )
        expect(injectHead(HTML, META)).not.toContain('rel="preload"')
    })

    test('preloads the champion splash exactly as the champion page requests it', () => {
        const html = injectHead(HTML, { ...META, championId: 'Ahri' })

        expect(html).toContain(
            '<link rel="preload" as="image" href="https://ddragon.leagueoflegends.com/cdn/img/champion/splash/Ahri_0.jpg" fetchpriority="high" referrerpolicy="no-referrer">',
        )
    })

    test('escapes the preloaded photo URL', () => {
        const html = injectHead(HTML, { ...META, playerPhoto: 'https://example.com/a.png"><script>' })

        expect(html).not.toContain('"><script>')
        expect(html).toContain('href="https://example.com/a.png&quot;&gt;&lt;script&gt;"')
    })

    test('lays the shell out of flow and behind the app, so removing it shifts nothing', () => {
        const head = injectHead(HTML, { ...META, h1: 'Faker' })

        expect(head).toContain('#pb-shell{position:absolute;top:0;left:0;width:100%;z-index:-1}')
        expect(head).toContain('body{isolation:isolate}')
    })

    test('marks noindex pages', () => {
        expect(injectHead(HTML, { ...META, noindex: true })).toContain('content="noindex, follow"')
        expect(injectHead(HTML, META)).toContain('content="index, follow, max-image-preview:large"')
    })
})

describe('injectShell', () => {
    test('leaves the document alone without a heading', () => {
        expect(injectShell(HTML, META)).toBe(HTML)
    })

    test('renders the heading and intro next to an empty #root, keeping replacement patterns literal', () => {
        const html = injectShell(HTML, { ...META, h1: 'Top $& <Mid>', intro: 'Costs $$5 $`' })

        expect(html).toContain('<div id="pb-shell"><div class="pb-shell-body"><h1>Top $&amp; &lt;Mid&gt;</h1><p>Costs $$5 $`</p>')
        // React renders into #root without touching the shell, so the shell's paint stays a
        // largest-contentful-paint candidate until the page removes it.
        expect(html).toContain('</div></div><div id="root"></div>')
        expect(html.match(/id="root"/g)).toHaveLength(1)
    })

    test('puts the champion splash above the heading, inside the shell', () => {
        const html = injectShell(HTML, { ...META, h1: 'Ahri Pro Builds', championId: 'Ahri' })

        expect(html).toMatch(/<div id="pb-shell"><img class="pb-shell-splash"[^>]*><div class="pb-shell-body"><h1>/)
    })

    test('paints the player photo from the HTML, the same URL the page and the preload use', () => {
        const photo = 'https://static.wikia.nocookie.net/lolesports_gamepedia_en/images/5/5a/T1_Faker.png'
        const html = injectShell(HTML, { ...META, h1: 'Faker', playerPhoto: photo })

        expect(html).toContain(
            `<img class="pb-shell-photo" src="${photo}/revision/latest/scale-to-width-down/640" alt="" width="352" height="260" fetchpriority="high" referrerpolicy="no-referrer">`,
        )
    })

    test('paints the champion splash from the HTML', () => {
        const html = injectShell(HTML, { ...META, h1: 'Ahri Pro Builds', championId: 'Ahri' })

        expect(html).toContain(
            '<img class="pb-shell-splash" src="https://ddragon.leagueoflegends.com/cdn/img/champion/splash/Ahri_0.jpg" alt="" width="1280" height="400" fetchpriority="high" referrerpolicy="no-referrer">',
        )
    })

    test('escapes the hero image URL', () => {
        const html = injectShell(HTML, { ...META, h1: 'Faker', playerPhoto: 'https://example.com/a.png"><script>' })

        expect(html).not.toContain('"><script>')
    })

    test('has no hero image on pages without one', () => {
        expect(injectShell(HTML, { ...META, h1: 'Pros' })).not.toContain('<img')
    })
})

describe('metaResponse', () => {
    test('answers 503 without caching when meta is unavailable', () => {
        expect(metaResponse(undefined)).toEqual({
            status: 503,
            headers: { 'Cache-Control': 'no-store', 'Retry-After': '120' },
        })
    })

    test('redirects only when a target is present', () => {
        expect(metaResponse({ ...META, status: 301, redirect: '/player/faker' })).toEqual({
            status: 301,
            headers: {},
            redirect: '/player/faker',
        })
        expect(metaResponse({ ...META, status: 301 }).status).toBe(200)
    })

    test('keeps 404 and 410 with a short edge cache', () => {
        expect(metaResponse({ ...META, status: 404 })).toEqual({
            status: 404,
            headers: { 'Cache-Control': 'public, max-age=0, s-maxage=60' },
        })
        expect(metaResponse({ ...META, status: 410 }).status).toBe(410)
    })

    test('caches regular pages at the edge', () => {
        const response = metaResponse(META)

        expect(response.status).toBe(200)
        expect(response.headers['Cache-Control']).toBe('public, max-age=0, s-maxage=300, stale-while-revalidate=60')
        expect(response.headers['CDN-Cache-Control']).toBe('public, s-maxage=300, stale-while-revalidate=60')
    })
})
