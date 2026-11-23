import { afterEach, describe, expect, spyOn, test } from 'bun:test'
import sharp from 'sharp'

import { createApp } from './app.ts'

const WIKI = 'https://static.wikia.nocookie.net/lolesports_gamepedia_en/images'
const FAKER_PATH = '/img/fandom/5/5a/T1_Faker.png/w640.webp'
const FAKER_UPSTREAM = `${WIKI}/5/5a/T1_Faker.png/revision/latest/scale-to-width-down/640`
const AHRI_UPSTREAM = 'https://ddragon.leagueoflegends.com/cdn/img/champion/splash/Ahri_0.jpg'
const WEBP_BYTES = new Uint8Array([0x52, 0x49, 0x46, 0x46, 1, 2, 3, 4])

type FetchImage = (request: Request) => Promise<Response>

function image(body: BodyInit = WEBP_BYTES, type = 'image/webp', init: ResponseInit = {}): Response {
    return new Response(body, { ...init, headers: { 'Content-Type': type, ...init.headers } })
}

function proxyWith(fetchImage: FetchImage = () => Promise.resolve(image())) {
    const requests: Request[] = []
    const app = createApp({
        indexHtml: '<html><head></head><body><div id="root"></div></body></html>',
        apiOrigin: 'http://api.test:3001',
        siteUrl: 'https://prosbase.com',
        fetchApi: () => Promise.reject(new Error('the image proxy must not call the API')),
        fetchImage: (request) => {
            requests.push(request)
            return fetchImage(request)
        },
    })
    return { get: (path: string) => app.request(`http://prosbase.com${path}`), requests }
}

const restoreAfterTest: (() => void)[] = []

function silenceErrors() {
    const spy = spyOn(console, 'error').mockImplementation(() => {})
    restoreAfterTest.push(() => spy.mockRestore())
    return spy
}

afterEach(() => restoreAfterTest.splice(0).forEach((restore) => restore()))

describe('wiki images', () => {
    test("serve Fandom's resized WebP from the site, byte for byte", async () => {
        const { get, requests } = proxyWith()

        const res = await get(FAKER_PATH)

        expect(res.status).toBe(200)
        expect(res.headers.get('Content-Type')).toBe('image/webp')
        expect(new Uint8Array(await res.arrayBuffer())).toEqual(WEBP_BYTES)
        expect(requests.map((r) => r.url)).toEqual([FAKER_UPSTREAM])
    })

    test('ask Fandom for WebP as a generic client and never follow a redirect', async () => {
        const { get, requests } = proxyWith()

        await get(FAKER_PATH)

        const [request] = requests
        expect(request?.method).toBe('GET')
        expect(request?.redirect).toBe('error')
        expect(request?.headers.get('Accept')).toBe('image/webp')
        expect(request?.headers.get('User-Agent')).toBe('Prosbase image proxy (+https://prosbase.com)')
        expect(request?.headers.get('Cookie')).toBeNull()
    })

    test('are cached for a week and revalidated in the background when no revision is pinned', async () => {
        const res = await proxyWith().get(FAKER_PATH)

        expect(res.headers.get('Cache-Control')).toBe('public, max-age=604800, stale-while-revalidate=86400')
    })

    test('are cached for good when the URL pins a revision', async () => {
        const { get, requests } = proxyWith()

        const res = await get(`${FAKER_PATH}?cb=20221015004607`)

        expect(res.headers.get('Cache-Control')).toBe('public, max-age=31536000, immutable')
        expect(requests[0]?.url).toBe(`${FAKER_UPSTREAM}?cb=20221015004607`)
    })

    test('forbid the image from loading anything and keep the content type from being sniffed', async () => {
        const res = await proxyWith().get(FAKER_PATH)

        expect(res.headers.get('Content-Security-Policy')).toBe("default-src 'none'")
        expect(res.headers.get('X-Content-Type-Options')).toBe('nosniff')
    })
})

describe('paths the proxy does not serve', () => {
    test.each([
        ['an unserved width', '/img/fandom/5/5a/T1_Faker.png/w100.webp'],
        ['an encoded traversal', '/img/fandom/5/5a/..%2F..%2Fx.png/w256.webp'],
        ['an unknown champion', '/img/splash/Newchamp_0.webp'],
        ['an unknown source', '/img/https://evil.example/x.webp'],
        ['a cache-buster that is not digits', `${FAKER_PATH}?cb=abc`],
    ])('answer 404 for %s without reaching any upstream, cached for an hour', async (_case, path) => {
        const { get, requests } = proxyWith()

        const res = await get(path)

        expect(res.status).toBe(404)
        expect(res.headers.get('Cache-Control')).toBe('public, max-age=3600')
        expect(requests).toHaveLength(0)
    })

    test('never fall through to the single-page app', async () => {
        const res = await proxyWith().get('/img/nothing-here')

        expect(res.status).toBe(404)
        expect(res.headers.get('Content-Type') ?? '').not.toContain('text/html')
    })
})

describe('upstream failures', () => {
    test('pass a missing upstream image on as a briefly cached 404, and ask again next time', async () => {
        const { get, requests } = proxyWith(() => Promise.resolve(new Response('gone', { status: 404 })))

        const first = await get(FAKER_PATH)
        await get(FAKER_PATH)

        expect(first.status).toBe(404)
        expect(first.headers.get('Cache-Control')).toBe('public, max-age=300')
        expect(requests).toHaveLength(2)
    })

    test.each<[string, FetchImage]>([
        ['an upstream error status', () => Promise.resolve(new Response('busy', { status: 503 }))],
        ['an unreachable upstream', () => Promise.reject(new TypeError('fetch failed'))],
        ['a timeout', () => Promise.reject(new DOMException('The operation timed out.', 'TimeoutError'))],
        ['a redirect', () => Promise.reject(new TypeError('unexpected redirect'))],
        ['an SVG', () => Promise.resolve(image('<svg onload="alert(1)"/>', 'image/svg+xml'))],
        ['an HTML page', () => Promise.resolve(image('<html></html>', 'text/html'))],
        ['no content type', () => Promise.resolve(new Response(WEBP_BYTES, { headers: { 'Content-Type': '' } }))],
        ['an empty body', () => Promise.resolve(image(new Uint8Array()))],
    ])('answer 502 without caching and log why for %s', async (_case, fetchImage) => {
        const errors = silenceErrors()
        const { get, requests } = proxyWith(fetchImage)

        const res = await get(FAKER_PATH)
        await get(FAKER_PATH)

        expect(res.status).toBe(502)
        expect(res.headers.get('Cache-Control')).toBe('no-store')
        expect(String(errors.mock.calls[0]?.[0])).toStartWith('[web] image proxy failed for /img/fandom/')
        expect(requests).toHaveLength(2)
    })

    test('accept the other raster types, with parameters on the content type', async () => {
        const res = await proxyWith(() => Promise.resolve(image(WEBP_BYTES, 'image/PNG; charset=binary'))).get(FAKER_PATH)

        expect(res.status).toBe(200)
        expect(res.headers.get('Content-Type')).toBe('image/png')
    })

    test('refuse a body over 3 MiB that announces its size, before reading it', async () => {
        silenceErrors()
        let pulled = false
        const body = new ReadableStream(
            {
                pull() {
                    pulled = true
                },
            },
            { highWaterMark: 0 },
        )
        const res = await proxyWith(() =>
            Promise.resolve(image(body, 'image/webp', { headers: { 'Content-Length': String(3 * 1024 * 1024 + 1) } })),
        ).get(FAKER_PATH)

        expect(res.status).toBe(502)
        expect(pulled).toBe(false)
    })

    test('stop reading a body that grows past 3 MiB without announcing its size', async () => {
        silenceErrors()
        const chunk = new Uint8Array(1024 * 1024)
        let sent = 0
        const body = new ReadableStream<Uint8Array>({
            pull(controller) {
                sent += 1
                controller.enqueue(chunk)
                if (sent > 10) controller.close()
            },
        })

        const res = await proxyWith(() => Promise.resolve(image(body))).get(FAKER_PATH)

        expect(res.status).toBe(502)
        expect(sent).toBeLessThan(10)
    })
})

describe('load on the web container', () => {
    test('concurrent requests for one image share one upstream fetch, and later ones are served from memory', async () => {
        const { get, requests } = proxyWith()

        const responses = await Promise.all([get(FAKER_PATH), get(FAKER_PATH), get(FAKER_PATH)])
        const later = await get(FAKER_PATH)

        expect(responses.map((r) => r.status)).toEqual([200, 200, 200])
        expect(later.status).toBe(200)
        expect(requests).toHaveLength(1)
    })

    test('at most six upstream fetches run at once', async () => {
        let inFlight = 0
        let peak = 0
        const { get } = proxyWith(async () => {
            inFlight += 1
            peak = Math.max(peak, inFlight)
            await Bun.sleep(5)
            inFlight -= 1
            return image()
        })

        const paths = Array.from({ length: 12 }, (_, i) => `/img/fandom/5/5a/Player_${i}.png/w256.webp`)
        const responses = await Promise.all(paths.map(get))

        expect(responses.every((r) => r.status === 200)).toBe(true)
        expect(peak).toBe(6)
    })
})

describe('champion splashes', () => {
    async function splashJpeg(): Promise<Uint8Array<ArrayBuffer>> {
        const noise = new Uint8Array(1920 * 1080 * 3).map((_, i) => (i * 2654435761) % 251)
        return new Uint8Array(
            await sharp(noise, { raw: { width: 1920, height: 1080, channels: 3 } })
                .jpeg({ quality: 90 })
                .toBuffer(),
        )
    }

    test("are Data Dragon's splash resized to 1280px and re-encoded as a smaller WebP", async () => {
        const jpeg = await splashJpeg()
        const { get, requests } = proxyWith(() => Promise.resolve(image(jpeg, 'image/jpeg')))

        const res = await get('/img/splash/Ahri_0.webp')
        const body = new Uint8Array(await res.arrayBuffer())
        const output = await sharp(body).metadata()

        expect(requests[0]?.url).toBe(AHRI_UPSTREAM)
        expect(res.status).toBe(200)
        expect(res.headers.get('Content-Type')).toBe('image/webp')
        expect(res.headers.get('Cache-Control')).toBe('public, max-age=604800, stale-while-revalidate=86400')
        expect(output.format).toBe('webp')
        expect(output.width).toBe(1280)
        expect(body.byteLength).toBeLessThan(jpeg.byteLength)
    })

    test('are never enlarged', async () => {
        const small = await sharp({ create: { width: 640, height: 360, channels: 3, background: '#336699' } })
            .jpeg()
            .toBuffer()
        const res = await proxyWith(() => Promise.resolve(image(new Uint8Array(small), 'image/jpeg'))).get('/img/splash/Ahri_0.webp')

        expect((await sharp(new Uint8Array(await res.arrayBuffer())).metadata()).width).toBe(640)
    })

    test('answer 502 when the upstream bytes are not a decodable image', async () => {
        const errors = silenceErrors()
        const res = await proxyWith(() => Promise.resolve(image('not a jpeg', 'image/jpeg'))).get('/img/splash/Ahri_0.webp')

        expect(res.status).toBe(502)
        expect(res.headers.get('Cache-Control')).toBe('no-store')
        expect(String(errors.mock.calls[0]?.[0])).toStartWith('[web] image proxy failed for /img/splash/Ahri_0.webp')
    })
})
