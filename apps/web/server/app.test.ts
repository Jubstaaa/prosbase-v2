import type { RouteMeta } from '@prosbase/shared/api'

import {
    afterAll,
    afterEach,
    beforeAll,
    beforeEach,
    describe,
    expect,
    jest,
    spyOn,
    test,
} from 'bun:test'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

import { createApp } from './app.ts'

const HTML =
    '<html><head><title>Old</title></head><body><div id="root"></div></body></html>'

const META: RouteMeta = {
    canonical: 'https://prosbase.com/player/faker',
    description: 'Pro player',
    ogImage: 'https://prosbase.com/og/default.png',
    ogType: 'profile',
    title: 'Faker',
}

type FetchApi = (request: Request) => Promise<Response>

function appWith(
    fetchApi: FetchApi = () => Promise.resolve(Response.json(META))
) {
    const requests: Request[] = []
    const app = createApp({
        apiOrigin: 'http://api.test:3001',
        fetchApi: request => {
            requests.push(request)
            return fetchApi(request)
        },
        indexHtml: HTML,
        siteUrl: 'https://prosbase.com',
    })
    return { app, requests }
}

function silenceErrors() {
    return spyOn(console, 'error').mockImplementation(() => {})
}

describe('security headers', () => {
    test('pages carry the baseline headers', async () => {
        const { app } = appWith()

        const res = await app.request('http://prosbase.com/player/faker')

        expect(res.status).toBe(200)
        expect(res.headers.get('X-Content-Type-Options')).toBe('nosniff')
        expect(res.headers.get('X-Frame-Options')).toBe('SAMEORIGIN')
        expect(res.headers.get('Referrer-Policy')).toBe(
            'strict-origin-when-cross-origin'
        )
        expect(res.headers.get('Strict-Transport-Security')).toBe(
            'max-age=31536000; includeSubDomains'
        )
    })

    test('proxied API responses and redirects carry them too', async () => {
        const { app } = appWith(() =>
            Promise.resolve(Response.json({ ok: true }))
        )

        const api = await app.request('http://prosbase.com/api/health')
        const redirect = await app.request('http://prosbase.com/lol/pros')

        expect(api.headers.get('X-Content-Type-Options')).toBe('nosniff')
        expect(redirect.status).toBe(301)
        expect(redirect.headers.get('X-Frame-Options')).toBe('SAMEORIGIN')
    })

    test('nothing restricts what the pages load or who may load their assets', async () => {
        const { app } = appWith()

        const res = await app.request(
            'http://prosbase.com/stream-overlay?key=k'
        )

        expect(res.headers.get('Content-Security-Policy')).toBeNull()
        expect(res.headers.get('Cross-Origin-Embedder-Policy')).toBeNull()
        expect(res.headers.get('Cross-Origin-Resource-Policy')).toBeNull()
        expect(res.headers.get('Cross-Origin-Opener-Policy')).toBeNull()
    })
})

describe('host redirect', () => {
    test('sends retired hostnames to the canonical host in a single hop', async () => {
        const { app, requests } = appWith()

        const res = await app.request(
            'http://beta.prosbase.com/lol/pros/?role=mid',
            {
                headers: { host: 'beta.prosbase.com' },
            }
        )

        expect(res.status).toBe(301)
        expect(res.headers.get('Location')).toBe(
            'https://prosbase.com/pros?role=mid'
        )
        expect(requests).toHaveLength(0)
    })

    test('keeps API paths intact when redirecting', async () => {
        const { app } = appWith()

        const res = await app.request(
            'http://www.prosbase.com/api/players/?page=2',
            {
                headers: { host: 'www.prosbase.com' },
            }
        )

        expect(res.headers.get('Location')).toBe(
            'https://prosbase.com/api/players/?page=2'
        )
    })

    test('cannot be turned into a redirect to another site', async () => {
        const { app } = appWith()

        const res = await app.request('http://beta.prosbase.com//evil.com/', {
            headers: { host: 'beta.prosbase.com' },
        })

        expect(res.headers.get('Location')).toBe(
            'https://prosbase.com/evil.com'
        )
    })

    test('serves the canonical host, localhost and unrelated hosts directly', async () => {
        const { app } = appWith()

        for (const host of [
            'prosbase.com',
            'localhost:8080',
            '10.0.0.5',
            'notprosbase.com',
        ]) {
            const res = await app.request(`http://${host}/pros`, {
                headers: { host },
            })
            expect(res.status).toBe(200)
        }
    })
})

describe('API proxy', () => {
    test('forwards the method, path, query, headers and body to the API origin', async () => {
        const { app, requests } = appWith(() =>
            Promise.resolve(
                Response.json(
                    { id: 7 },
                    { headers: { 'Set-Cookie': 'session=abc' }, status: 201 }
                )
            )
        )

        const res = await app.request(
            'http://prosbase.com/api/admin/players?source=manual',
            {
                body: JSON.stringify({ rosterName: 'Faker' }),
                headers: {
                    'CF-Connecting-IP': '203.0.113.9',
                    'Content-Type': 'application/json',
                    'Cookie': 'session=abc',
                },
                method: 'POST',
            }
        )

        const forwarded = requests[0]!
        expect(forwarded.url).toBe(
            'http://api.test:3001/api/admin/players?source=manual'
        )
        expect(forwarded.method).toBe('POST')
        expect(forwarded.headers.get('cookie')).toBe('session=abc')
        expect(forwarded.headers.get('cf-connecting-ip')).toBe('203.0.113.9')
        expect(await forwarded.json()).toEqual({ rosterName: 'Faker' })
        expect(res.status).toBe(201)
        expect(res.headers.get('Set-Cookie')).toBe('session=abc')
        expect(await res.json()).toEqual({ id: 7 })
    })

    test('passes API errors through unchanged', async () => {
        const { app } = appWith(() =>
            Promise.resolve(
                Response.json({ error: 'Player not found' }, { status: 404 })
            )
        )

        const res = await app.request('http://prosbase.com/api/players/nobody')

        expect(res.status).toBe(404)
        expect(await res.json()).toEqual({ error: 'Player not found' })
    })

    test('answers 502 and logs when the API is unreachable', async () => {
        const errors = silenceErrors()
        const { app } = appWith(() =>
            Promise.reject(new TypeError('connection refused'))
        )

        const res = await app.request('http://prosbase.com/api/players')

        expect(res.status).toBe(502)
        expect(await res.json()).toEqual({ error: 'Upstream unavailable' })
        expect(errors).toHaveBeenCalledTimes(1)
        errors.mockRestore()
    })
})

describe('pages', () => {
    test('render the route meta into the document', async () => {
        const { app, requests } = appWith()

        const res = await app.request('http://prosbase.com/player/faker')

        expect(await res.text()).toContain('<title>Faker</title>')
        expect(requests[0]!.url).toBe(
            'http://api.test:3001/api/meta?path=%2Fplayer%2Ffaker'
        )
    })

    test('answer 503 without caching and log why when meta cannot be loaded', async () => {
        const errors = silenceErrors()
        const { app } = appWith(() =>
            Promise.reject(new TypeError('connection refused'))
        )

        const res = await app.request('http://prosbase.com/player/faker')

        expect(res.status).toBe(503)
        expect(res.headers.get('Cache-Control')).toBe('no-store')
        expect(await res.text()).toContain('Temporarily Unavailable')
        expect(errors).toHaveBeenCalledTimes(1)
        errors.mockRestore()
    })

    test('collapse trailing slashes with a redirect', async () => {
        const { app } = appWith()

        const res = await app.request('http://prosbase.com/pros/')

        expect(res.status).toBe(301)
        expect(res.headers.get('Location')).toBe('/pros')
    })

    test('a redirect from the route meta is a 301 that keeps the query', async () => {
        const { app } = appWith(() =>
            Promise.resolve(
                Response.json({
                    ...META,
                    redirect: '/champions/Ahri',
                    status: 301,
                })
            )
        )

        const res = await app.request(
            'http://prosbase.com/champions/ahri?patch=15.1'
        )

        expect(res.status).toBe(301)
        expect(res.headers.get('Location')).toBe('/champions/Ahri?patch=15.1')
    })

    test('a meta redirect is asked for again on the next request, never served from the cache', async () => {
        const { app, requests } = appWith(() =>
            Promise.resolve(
                Response.json({
                    ...META,
                    redirect: '/champions/Ahri',
                    status: 301,
                })
            )
        )

        await app.request('http://prosbase.com/champions/ahri')
        const second = await app.request(
            'http://prosbase.com/champions/ahri?patch=15.1'
        )

        expect(second.status).toBe(301)
        expect(second.headers.get('Location')).toBe(
            '/champions/Ahri?patch=15.1'
        )
        expect(requests).toHaveLength(2)
    })
})

describe('meta cache', () => {
    const PAGE = 'http://prosbase.com/player/faker'

    beforeEach(() => {
        jest.useFakeTimers()
        jest.advanceTimersByTime(1)
    })
    afterEach(() => {
        jest.useRealTimers()
    })

    test('serves a path from memory for a minute, then asks the API again', async () => {
        const { app, requests } = appWith()

        await app.request(PAGE)
        jest.advanceTimersByTime(59_000)
        await app.request(PAGE)
        expect(requests).toHaveLength(1)

        jest.advanceTimersByTime(2_000)
        const res = await app.request(PAGE)
        expect(requests).toHaveLength(2)
        expect(await res.text()).toContain('<title>Faker</title>')
    })

    test('concurrent requests for a path share one lookup', async () => {
        const { app, requests } = appWith()

        const pages = await Promise.all([
            app.request(PAGE),
            app.request(PAGE),
            app.request(PAGE),
        ])

        expect(pages.map(res => res.status)).toEqual([200, 200, 200])
        expect(requests).toHaveLength(1)
    })

    test('replays the last good meta for as long as the API stays away', async () => {
        const errors = silenceErrors()
        let healthy = true
        const { app, requests } = appWith(() =>
            healthy
                ? Promise.resolve(Response.json(META))
                : Promise.reject(new TypeError('connection refused'))
        )

        await app.request(PAGE)
        healthy = false
        jest.advanceTimersByTime(5 * 60_000)

        for (const attempt of [1, 2]) {
            const res = await app.request(PAGE)
            expect(res.status).toBe(200)
            expect(await res.text()).toContain('<title>Faker</title>')
            expect(requests).toHaveLength(1 + attempt)
        }
        expect(errors).toHaveBeenCalledTimes(2)
        errors.mockRestore()
    })

    test('never caches a redirect or a 404, nor lets one replace the last good meta', async () => {
        const errors = silenceErrors()
        let answer: () => Response = () => Response.json(META)
        const { app, requests } = appWith(() => Promise.try(answer))

        await app.request(PAGE)
        jest.advanceTimersByTime(61_000)
        answer = () => Response.json({ ...META, status: 404 })
        expect((await app.request(PAGE)).status).toBe(404)
        expect((await app.request(PAGE)).status).toBe(404)
        expect(requests).toHaveLength(3)

        answer = () => {
            throw new TypeError('connection refused')
        }
        const res = await app.request(PAGE)
        expect(res.status).toBe(200)
        expect(await res.text()).toContain('<title>Faker</title>')
        errors.mockRestore()
    })

    test('holds at most 5000 paths, dropping the least recently used', async () => {
        const { app, requests } = appWith()

        for (let i = 0; i <= 5000; i++)
            await app.request(`http://prosbase.com/player/p${i}`)
        expect(requests).toHaveLength(5001)

        await app.request('http://prosbase.com/player/p5000')
        expect(requests).toHaveLength(5001)
        await app.request('http://prosbase.com/player/p0')
        expect(requests).toHaveLength(5002)
    })
})

describe('static files', () => {
    let dir: string
    let originalCwd: string

    beforeAll(async () => {
        dir = await mkdtemp(join(tmpdir(), 'prosbase-web-static-'))
        await mkdir(join(dir, 'dist', 'ranks'), { recursive: true })
        await mkdir(join(dir, 'dist', 'runes'), { recursive: true })
        await mkdir(join(dir, 'dist', 'regions'), { recursive: true })
        await mkdir(join(dir, 'dist', 'champions'), { recursive: true })
        await writeFile(join(dir, 'dist', 'ranks', 'gold.webp'), 'webp')
        await writeFile(join(dir, 'dist', 'runes', '8112.webp'), 'webp')
        await writeFile(join(dir, 'dist', 'regions', 'kr.svg'), '<svg/>')
        await writeFile(join(dir, 'dist', 'champions', 'Ahri.webp'), 'webp')
        await writeFile(join(dir, 'dist', 'robots.txt'), 'User-agent: *')

        originalCwd = process.cwd()
        process.chdir(dir)
    })

    afterAll(async () => {
        process.chdir(originalCwd)
        await rm(dir, { force: true, recursive: true })
    })

    test('caches the self-hosted rank, rune, region and champion icons for a week, as their names carry no hash', async () => {
        const { app } = appWith()

        for (const path of [
            '/ranks/gold.webp',
            '/runes/8112.webp',
            '/regions/kr.svg',
            '/champions/Ahri.webp',
        ]) {
            const res = await app.request(`http://prosbase.com${path}`)
            expect(res.status).toBe(200)
            expect(res.headers.get('Cache-Control')).toBe(
                'public, max-age=604800, stale-while-revalidate=86400'
            )
        }
    })

    test('leaves other public files to the default cache rules', async () => {
        const { app } = appWith()

        const res = await app.request('http://prosbase.com/robots.txt')

        expect(res.status).toBe(200)
        expect(res.headers.get('Cache-Control')).toBeNull()
    })
})

describe('sitemaps', () => {
    test('the index and its files come from the API, which builds them from the database', async () => {
        const { app, requests } = appWith(() =>
            Promise.resolve(
                new Response('<sitemapindex/>', {
                    headers: {
                        'Content-Type': 'application/xml; charset=utf-8',
                    },
                })
            )
        )

        const index = await app.request('http://prosbase.com/sitemap.xml')
        const file = await app.request(
            'http://prosbase.com/sitemaps/players-0.xml'
        )

        expect(index.status).toBe(200)
        expect(index.headers.get('Content-Type')).toStartWith('application/xml')
        expect(await file.text()).toBe('<sitemapindex/>')
        expect(requests.map(request => request.url)).toEqual([
            'http://api.test:3001/api/sitemap.xml',
            'http://api.test:3001/api/sitemaps/players-0.xml',
        ])
    })

    test.each([
        '/sitemaps/A.xml',
        '/sitemaps/a_b.xml',
        '/sitemaps/x.xml.bak',
        '/sitemaps/..%2Fx.xml',
    ])('%s is not forwarded to the sitemap API', async path => {
        const { app, requests } = appWith()

        await app.request(`http://prosbase.com${path}`)

        expect(
            requests
                .map(request => new URL(request.url).pathname)
                .filter(pathname => pathname.startsWith('/api/sitemaps'))
        ).toEqual([])
    })

    test('an unreachable API is a 502, not the app shell', async () => {
        silenceErrors()
        const { app } = appWith(() => Promise.reject(new Error('down')))

        const res = await app.request('http://prosbase.com/sitemap.xml')

        expect(res.status).toBe(502)
    })
})

describe('API proxy paths', () => {
    test('encoded paths and queries reach the API byte for byte', async () => {
        const { app, requests } = appWith(() =>
            Promise.resolve(Response.json({ ok: true }))
        )

        await app.request(
            'http://prosbase.com/api/players/caf%C3%A9%20x?q=a%26b'
        )
        await app.request('http://prosbase.com/api/players/a%2Fb')

        expect(requests.map(request => request.url)).toEqual([
            'http://api.test:3001/api/players/caf%C3%A9%20x?q=a%26b',
            'http://api.test:3001/api/players/a%2Fb',
        ])
    })

    test.each(['/api/..%5Cx', '/api/a%5C..%5C..%5Cy'])(
        '%s stays under /api upstream',
        async path => {
            const { app, requests } = appWith(() =>
                Promise.resolve(Response.json({ ok: true }))
            )

            await app.request(`http://prosbase.com${path}`)

            expect(requests).toHaveLength(1)
            expect(new URL(requests[0]!.url).pathname).toStartWith('/api/')
        }
    )
})
