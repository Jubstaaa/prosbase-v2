import type { ServerBuild } from 'react-router'

import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
    afterAll,
    beforeAll,
    describe,
    expect,
    type Mock,
    test,
    vi,
} from 'vitest'

import { createApp, withErrorLogging } from './app.ts'

type FetchApi = (request: Request) => Promise<Response>

function appWith(
    fetchApi: FetchApi = () => Promise.resolve(Response.json({}))
) {
    const requests: Request[] = []
    const documents: string[] = []
    const logger = { error: vi.fn() }
    const app = createApp({
        apiOrigin: 'http://api.test:3001',
        fetchApi: request => {
            requests.push(request)
            return fetchApi(request)
        },
        handleDocument: request => {
            documents.push(request.url)
            const url = new URL(request.url)
            return Promise.resolve(
                new Response(`document ${url.pathname}${url.search}`)
            )
        },
        logger,
        siteUrl: 'https://prosbase.com',
    })
    return { app, documents, logger, requests }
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

    test("addresses the API by its own host and keeps the visitor's in X-Forwarded-Host", async () => {
        const { app, requests } = appWith()

        await app.request('http://prosbase.com/api/players', {
            headers: { host: 'prosbase.com' },
        })

        const forwarded = requests[0]!
        expect(forwarded.headers.get('host')).toBe('api.test:3001')
        expect(forwarded.headers.get('x-forwarded-host')).toBe('prosbase.com')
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
        const { app, logger } = appWith(() =>
            Promise.reject(new TypeError('connection refused'))
        )

        const res = await app.request('http://prosbase.com/api/players')

        expect(res.status).toBe(502)
        expect(await res.json()).toEqual({ error: 'Upstream unavailable' })
        expect(logger.error).toHaveBeenCalledTimes(1)
    })
})

describe('pages', () => {
    test('go to the React Router document handler', async () => {
        const { app, documents } = appWith()

        const res = await app.request('http://prosbase.com/player/faker?x=1')

        expect(res.status).toBe(200)
        expect(await res.text()).toBe('document /player/faker?x=1')
        expect(documents).toEqual(['http://prosbase.com/player/faker?x=1'])
    })

    test('collapse trailing slashes with a redirect', async () => {
        const { app, documents } = appWith()

        const res = await app.request('http://prosbase.com/pros/')

        expect(res.status).toBe(301)
        expect(res.headers.get('Location')).toBe('/pros')
        expect(documents).toHaveLength(0)
    })
})

describe('static files', () => {
    let dir: string
    let originalCwd: string

    beforeAll(async () => {
        dir = await mkdtemp(join(tmpdir(), 'prosbase-web-static-'))
        await mkdir(join(dir, 'build', 'client', 'ranks'), { recursive: true })
        await mkdir(join(dir, 'build', 'client', 'runes'), { recursive: true })
        await mkdir(join(dir, 'build', 'client', 'regions'), {
            recursive: true,
        })
        await mkdir(join(dir, 'build', 'client', 'champions'), {
            recursive: true,
        })
        await writeFile(
            join(dir, 'build', 'client', 'ranks', 'gold.webp'),
            'webp'
        )
        await writeFile(
            join(dir, 'build', 'client', 'runes', '8112.webp'),
            'webp'
        )
        await writeFile(
            join(dir, 'build', 'client', 'regions', 'kr.svg'),
            '<svg/>'
        )
        await writeFile(
            join(dir, 'build', 'client', 'champions', 'Ahri.webp'),
            'webp'
        )
        await writeFile(
            join(dir, 'build', 'client', 'robots.txt'),
            'User-agent: *'
        )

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
        expect(index.headers.get('Content-Type')).toMatch(/^application\/xml/)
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
            expect(new URL(requests[0]!.url).pathname).toMatch(/^\/api\//)
        }
    )
})

describe('withErrorLogging', () => {
    const build = { entry: { module: {} } } as unknown as ServerBuild

    function handleErrorOf(logger: { error: Mock }) {
        const handleError = withErrorLogging(build, logger).entry.module
            .handleError
        if (!handleError) throw new Error('handleError is missing')
        return handleError
    }

    test('logs a server render error at error level, which reports it', () => {
        const logger = { error: vi.fn() }
        const error = new Error('loader exploded')

        handleErrorOf(logger)(error, {
            request: new Request('https://prosbase.com/leaderboards?page=2'),
        } as never)

        expect(logger.error).toHaveBeenCalledWith(
            { err: error, path: '/leaderboards' },
            'Server render failed'
        )
    })

    test('ignores errors of requests the client aborted', () => {
        const logger = { error: vi.fn() }
        const controller = new AbortController()
        controller.abort()

        handleErrorOf(logger)(new Error('aborted'), {
            request: new Request('https://prosbase.com/', {
                signal: controller.signal,
            }),
        } as never)

        expect(logger.error).not.toHaveBeenCalled()
    })
})
