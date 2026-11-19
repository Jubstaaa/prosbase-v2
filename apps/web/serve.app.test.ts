import { describe, expect, spyOn, test } from 'bun:test'
import type { RouteMeta } from '@prosbase/types'

import { createApp } from './serve.app.ts'

const HTML = '<html><head><title>Old</title></head><body><div id="root"></div></body></html>'

const META: RouteMeta = {
    title: 'Faker',
    description: 'Pro player',
    canonical: 'https://prosbase.com/player/faker',
    ogImage: 'https://prosbase.com/og/default.png',
    ogType: 'profile',
}

type FetchApi = (request: Request) => Promise<Response>

function appWith(fetchApi: FetchApi = async () => Response.json(META)) {
    const requests: Request[] = []
    const app = createApp({
        indexHtml: HTML,
        apiOrigin: 'http://api.test:3001',
        siteUrl: 'https://prosbase.com',
        fetchApi: (request) => {
            requests.push(request)
            return fetchApi(request)
        },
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
        expect(res.headers.get('Referrer-Policy')).toBe('strict-origin-when-cross-origin')
        expect(res.headers.get('Strict-Transport-Security')).toBe('max-age=31536000; includeSubDomains')
    })

    test('proxied API responses and redirects carry them too', async () => {
        const { app } = appWith(async () => Response.json({ ok: true }))

        const api = await app.request('http://prosbase.com/api/health')
        const redirect = await app.request('http://prosbase.com/lol/pros')

        expect(api.headers.get('X-Content-Type-Options')).toBe('nosniff')
        expect(redirect.status).toBe(301)
        expect(redirect.headers.get('X-Frame-Options')).toBe('SAMEORIGIN')
    })

    test('nothing restricts what the pages load or who may load their assets', async () => {
        const { app } = appWith()

        const res = await app.request('http://prosbase.com/stream-overlay?key=k')

        expect(res.headers.get('Content-Security-Policy')).toBeNull()
        expect(res.headers.get('Cross-Origin-Embedder-Policy')).toBeNull()
        expect(res.headers.get('Cross-Origin-Resource-Policy')).toBeNull()
        expect(res.headers.get('Cross-Origin-Opener-Policy')).toBeNull()
    })
})

describe('host redirect', () => {
    test('sends retired hostnames to the canonical host in a single hop', async () => {
        const { app, requests } = appWith()

        const res = await app.request('http://beta.prosbase.com/lol/pros/?role=mid', {
            headers: { host: 'beta.prosbase.com' },
        })

        expect(res.status).toBe(301)
        expect(res.headers.get('Location')).toBe('https://prosbase.com/pros?role=mid')
        expect(requests).toHaveLength(0)
    })

    test('keeps API paths intact when redirecting', async () => {
        const { app } = appWith()

        const res = await app.request('http://www.prosbase.com/api/players/?page=2', {
            headers: { host: 'www.prosbase.com' },
        })

        expect(res.headers.get('Location')).toBe('https://prosbase.com/api/players/?page=2')
    })

    test('cannot be turned into a redirect to another site', async () => {
        const { app } = appWith()

        const res = await app.request('http://beta.prosbase.com//evil.com/', {
            headers: { host: 'beta.prosbase.com' },
        })

        expect(res.headers.get('Location')).toBe('https://prosbase.com/evil.com')
    })

    test('serves the canonical host, localhost and unrelated hosts directly', async () => {
        const { app } = appWith()

        for (const host of ['prosbase.com', 'localhost:8080', '10.0.0.5', 'notprosbase.com']) {
            const res = await app.request(`http://${host}/pros`, { headers: { host } })
            expect(res.status).toBe(200)
        }
    })
})

describe('API proxy', () => {
    test('forwards the method, path, query, headers and body to the API origin', async () => {
        const { app, requests } = appWith(async () => Response.json({ id: 7 }, { status: 201, headers: { 'Set-Cookie': 'session=abc' } }))

        const res = await app.request('http://prosbase.com/api/admin/players?source=manual', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', Cookie: 'session=abc', 'CF-Connecting-IP': '203.0.113.9' },
            body: JSON.stringify({ rosterName: 'Faker' }),
        })

        const forwarded = requests[0]!
        expect(forwarded.url).toBe('http://api.test:3001/api/admin/players?source=manual')
        expect(forwarded.method).toBe('POST')
        expect(forwarded.headers.get('cookie')).toBe('session=abc')
        expect(forwarded.headers.get('cf-connecting-ip')).toBe('203.0.113.9')
        expect(await forwarded.json()).toEqual({ rosterName: 'Faker' })
        expect(res.status).toBe(201)
        expect(res.headers.get('Set-Cookie')).toBe('session=abc')
        expect(await res.json()).toEqual({ id: 7 })
    })

    test('passes API errors through unchanged', async () => {
        const { app } = appWith(async () => Response.json({ error: 'Player not found' }, { status: 404 }))

        const res = await app.request('http://prosbase.com/api/players/nobody')

        expect(res.status).toBe(404)
        expect(await res.json()).toEqual({ error: 'Player not found' })
    })

    test('answers 502 and logs when the API is unreachable', async () => {
        const errors = silenceErrors()
        const { app } = appWith(async () => {
            throw new TypeError('connection refused')
        })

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
        expect(requests[0]!.url).toBe('http://api.test:3001/api/meta?path=%2Fplayer%2Ffaker')
    })

    test('answer 503 without caching and log why when meta cannot be loaded', async () => {
        const errors = silenceErrors()
        const { app } = appWith(async () => {
            throw new TypeError('connection refused')
        })

        const res = await app.request('http://prosbase.com/player/faker')

        expect(res.status).toBe(503)
        expect(res.headers.get('Cache-Control')).toBe('no-store')
        expect(await res.text()).toContain('Temporarily Unavailable')
        expect(errors).toHaveBeenCalledTimes(1)
        errors.mockRestore()
    })

    test('replay the last good meta when the API goes away', async () => {
        const errors = silenceErrors()
        let healthy = true
        const now = spyOn(Date, 'now')
        const { app } = appWith(async () => {
            if (!healthy) throw new TypeError('connection refused')
            return Response.json(META)
        })

        now.mockReturnValue(1_000_000)
        await app.request('http://prosbase.com/player/faker')
        healthy = false
        now.mockReturnValue(1_000_000 + 5 * 60_000)
        const res = await app.request('http://prosbase.com/player/faker')

        expect(res.status).toBe(200)
        expect(await res.text()).toContain('<title>Faker</title>')
        now.mockRestore()
        errors.mockRestore()
    })

    test('collapse trailing slashes with a redirect', async () => {
        const { app } = appWith()

        const res = await app.request('http://prosbase.com/pros/')

        expect(res.status).toBe(301)
        expect(res.headers.get('Location')).toBe('/pros')
    })
})
