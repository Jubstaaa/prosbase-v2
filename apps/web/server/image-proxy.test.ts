import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, jest, spyOn, test } from 'bun:test'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import sharp from 'sharp'

import { createApp } from './app.ts'
import type { ImageProxyOptions } from './image-proxy.ts'

const WIKI = 'https://static.wikia.nocookie.net/lolesports_gamepedia_en/images'
const REVISION = '20221015004607'
const FAKER_PATH = '/img/fandom/5/5a/T1_Faker.png/w640.webp'
const FAKER_UPSTREAM = `${WIKI}/5/5a/T1_Faker.png/revision/latest/scale-to-width-down/640`
const AHRI_PATH = '/img/splash/Ahri_0.webp'
const AHRI_UPSTREAM = 'https://ddragon.leagueoflegends.com/cdn/img/champion/splash/Ahri_0.jpg'
const WEBP_BYTES = new Uint8Array([0x52, 0x49, 0x46, 0x46, 1, 2, 3, 4])
const MIB = 1024 * 1024
const MAX_BODY = 3 * MIB

type FetchImage = (request: Request) => Promise<Response>

function image(body: BodyInit = WEBP_BYTES, type = 'image/webp', init: ResponseInit = {}): Response {
    return new Response(body, { ...init, headers: { 'Content-Type': type, ...init.headers } })
}

function proxyWith(fetchImage: FetchImage = () => Promise.resolve(image()), options: Omit<ImageProxyOptions, 'fetchImage'> = {}) {
    const requests: Request[] = []
    const app = createApp({
        indexHtml: '<html><head></head><body><div id="root"></div></body></html>',
        apiOrigin: 'http://api.test:3001',
        siteUrl: 'https://prosbase.com',
        fetchApi: () => Promise.reject(new Error('the image proxy must not call the API')),
        imageProxy: {
            ...options,
            fetchImage: (request) => {
                requests.push(request)
                return fetchImage(request)
            },
        },
    })
    return { get: (path: string) => app.request(`http://prosbase.com${path}`), requests }
}

// What a real fetch does with a host that never answers: nothing, until its signal aborts.
function hangUntilAborted(request: Request): Promise<Response> {
    return new Promise((_resolve, reject) => {
        request.signal.addEventListener('abort', () => reject(request.signal.reason as Error), { once: true })
    })
}

function thumbnail(i: number): string {
    return `/img/fandom/5/5a/Player_${i}.png/w256.webp`
}

function hero(i: number): string {
    return `/img/fandom/5/5a/Player_${i}.png/w640.webp`
}

function inFlightCounter(respond: () => Promise<Response> = () => Promise.resolve(image())) {
    const counter = {
        inFlight: 0,
        peak: 0,
        fetch: async () => {
            counter.inFlight += 1
            counter.peak = Math.max(counter.peak, counter.inFlight)
            try {
                await Bun.sleep(5)
                return await respond()
            } finally {
                counter.inFlight -= 1
            }
        },
    }
    return counter
}

async function splashJpeg(): Promise<Uint8Array<ArrayBuffer>> {
    const noise = new Uint8Array(1920 * 1080 * 3).map((_, i) => (i * 2654435761) % 251)
    return new Uint8Array(
        await sharp(noise, { raw: { width: 1920, height: 1080, channels: 3 } })
            .jpeg({ quality: 90 })
            .toBuffer(),
    )
}

const restoreAfterTest: (() => void)[] = []

function silenceErrors() {
    const spy = spyOn(console, 'error').mockImplementation(() => {})
    restoreAfterTest.push(() => spy.mockRestore())
    return spy
}

afterEach(() => restoreAfterTest.splice(0).forEach((restore) => restore()))

describe('routing', () => {
    let dir: string
    let originalCwd: string

    // A file in dist at the same path must not shadow the proxy, nor the page shell answer for it.
    beforeAll(async () => {
        dir = await mkdtemp(join(tmpdir(), 'prosbase-web-img-'))
        await mkdir(join(dir, 'dist', 'img', 'splash'), { recursive: true })
        await writeFile(join(dir, 'dist', 'img', 'splash', 'Ahri_0.webp'), 'a static file')
        originalCwd = process.cwd()
        process.chdir(dir)
    })

    afterAll(async () => {
        process.chdir(originalCwd)
        await rm(dir, { recursive: true, force: true })
    })

    test('/img is answered by the proxy ahead of the static files and the pages, with the security headers', async () => {
        const jpeg = await splashJpeg()
        const { get, requests } = proxyWith(() => Promise.resolve(image(jpeg, 'image/jpeg')))

        const proxied = await get(AHRI_PATH)
        const unserved = await get('/img/nothing-here')

        expect(requests.map((r) => r.url)).toEqual([AHRI_UPSTREAM])
        expect(proxied.headers.get('Content-Type')).toBe('image/webp')
        expect(await proxied.text()).not.toBe('a static file')
        expect(proxied.headers.get('X-Content-Type-Options')).toBe('nosniff')
        expect(proxied.headers.get('Strict-Transport-Security')).toBe('max-age=31536000; includeSubDomains')
        expect(unserved.status).toBe(404)
        expect(unserved.headers.get('Content-Type') ?? '').not.toContain('text/html')
    })
})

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

    test('paths that differ only in an older revision share one upstream fetch, which names the first revision', async () => {
        const { get, requests } = proxyWith()

        await get(`${FAKER_PATH}?cb=${REVISION}`)
        await get(`${FAKER_PATH}?cb=20250101000000`)
        await get(FAKER_PATH)

        expect(requests.map((r) => r.url)).toEqual([`${FAKER_UPSTREAM}?cb=${REVISION}`])
    })

    test('accept the other raster types, with parameters on the content type', async () => {
        const res = await proxyWith(() => Promise.resolve(image(WEBP_BYTES, 'image/PNG; charset=binary'))).get(FAKER_PATH)

        expect(res.status).toBe(200)
        expect(res.headers.get('Content-Type')).toBe('image/png')
    })
})

// Every /img response forbids the body from loading anything, whatever its status.
describe('cache headers', () => {
    const CSP = "default-src 'none'"

    // cb only busts caches: Fandom's revision/latest is whatever the wiki holds now, so even a cb
    // URL may change (a vandalised upload) and must not be frozen at the edge for a year.
    test('a wiki image with a cache-buster is cached for 30 days, never as immutable', async () => {
        const res = await proxyWith().get(`${FAKER_PATH}?cb=${REVISION}`)

        expect(res.status).toBe(200)
        expect(res.headers.get('Cache-Control')).toBe('public, max-age=2592000, stale-while-revalidate=86400')
        expect(res.headers.get('Content-Security-Policy')).toBe(CSP)
    })

    // A vandalised upload that the wiki reverts must not stay on visitors' screens for a week.
    test('a wiki image without a cache-buster is cached for a day and revalidated in the background', async () => {
        const res = await proxyWith().get(FAKER_PATH)

        expect(res.headers.get('Cache-Control')).toBe('public, max-age=86400, stale-while-revalidate=86400')
        expect(res.headers.get('Content-Security-Policy')).toBe(CSP)
    })

    test('a splash is cached for a week and revalidated in the background', async () => {
        const jpeg = await splashJpeg()
        const res = await proxyWith(() => Promise.resolve(image(jpeg, 'image/jpeg'))).get(AHRI_PATH)

        expect(res.status).toBe(200)
        expect(res.headers.get('Cache-Control')).toBe('public, max-age=604800, stale-while-revalidate=86400')
        expect(res.headers.get('Content-Security-Policy')).toBe(CSP)
    })

    test('a path the proxy does not serve is a 404 cached for an hour', async () => {
        const res = await proxyWith().get('/img/splash/Ahri_1.webp')

        expect(res.status).toBe(404)
        expect(res.headers.get('Cache-Control')).toBe('public, max-age=3600')
        expect(res.headers.get('Content-Security-Policy')).toBe(CSP)
    })

    test('a missing upstream image is a 404 cached for five minutes', async () => {
        const res = await proxyWith(() => Promise.resolve(new Response('gone', { status: 404 }))).get(FAKER_PATH)

        expect(res.status).toBe(404)
        expect(res.headers.get('Cache-Control')).toBe('public, max-age=300')
        expect(res.headers.get('Content-Security-Policy')).toBe(CSP)
    })

    test('an upstream failure is a 502 that is never cached', async () => {
        silenceErrors()
        const res = await proxyWith(() => Promise.resolve(new Response('busy', { status: 503 }))).get(FAKER_PATH)

        expect(res.status).toBe(502)
        expect(res.headers.get('Cache-Control')).toBe('no-store')
        expect(res.headers.get('Content-Security-Policy')).toBe(CSP)
    })

    test('a full queue is a 503 that is never cached and asks to retry shortly', async () => {
        silenceErrors()
        const { get } = proxyWith(hangUntilAborted, { upstreamTimeoutMs: 200 })

        const pending = Array.from({ length: 52 }, (_, i) => get(hero(i)))
        const res = await get(hero(99))
        await Promise.all(pending)

        expect(res.status).toBe(503)
        expect(res.headers.get('Cache-Control')).toBe('no-store')
        expect(res.headers.get('Retry-After')).toBe('5')
        expect(res.headers.get('Content-Security-Policy')).toBe(CSP)
    })
})

describe('paths the proxy does not serve', () => {
    test.each([
        ['an unserved width', '/img/fandom/5/5a/T1_Faker.png/w100.webp'],
        ['an encoded traversal', '/img/fandom/5/5a/..%2F..%2Fx.png/w256.webp'],
        ['an unknown champion', '/img/splash/Newchamp_0.webp'],
        ['a skin the site never shows', '/img/splash/Ahri_12.webp'],
        ['an unknown source', '/img/https://evil.example/x.webp'],
        ['a cache-buster that is not a timestamp', `${FAKER_PATH}?cb=abc`],
        ['a repeated cache-buster', `${FAKER_PATH}?cb=${REVISION}&cb=${REVISION}`],
        ['two cache-busters', `${FAKER_PATH}?cb=1&cb=2`],
        ['an empty cache-buster', `${FAKER_PATH}?cb=`],
        ['another parameter', `${FAKER_PATH}?foo=1`],
        ['a query on a splash', `${AHRI_PATH}?cb=${REVISION}`],
    ])('answer 404 for %s without reaching any upstream', async (_case, path) => {
        const { get, requests } = proxyWith()

        const res = await get(path)

        expect(res.status).toBe(404)
        expect(res.headers.get('Cache-Control')).toBe('public, max-age=3600')
        expect(requests).toHaveLength(0)
    })
})

describe('upstream failures', () => {
    test('pass a missing upstream image on as a 404, and ask again next time', async () => {
        const { get, requests } = proxyWith(() => Promise.resolve(new Response('gone', { status: 404 })))

        const first = await get(FAKER_PATH)
        await get(FAKER_PATH)

        expect(first.status).toBe(404)
        expect(requests).toHaveLength(2)
    })

    // Data Dragon answers a file it does not have with 403 and an XML error, not 404.
    test("read Data Dragon's 403 as a missing splash", async () => {
        const res = await proxyWith(() =>
            Promise.resolve(new Response('<Error/>', { status: 403, headers: { 'Content-Type': 'application/xml' } })),
        ).get(AHRI_PATH)

        expect(res.status).toBe(404)
        expect(res.headers.get('Cache-Control')).toBe('public, max-age=300')
    })

    test.each([403, 429])("treat Fandom's %p as a failure, not a missing image", async (status) => {
        silenceErrors()
        const res = await proxyWith(() => Promise.resolve(new Response('no', { status }))).get(FAKER_PATH)

        expect(res.status).toBe(502)
        expect(res.headers.get('Cache-Control')).toBe('no-store')
    })

    test.each<[string, FetchImage]>([
        ['an upstream error status', () => Promise.resolve(new Response('busy', { status: 503 }))],
        ['an unreachable upstream', () => Promise.reject(new TypeError('fetch failed'))],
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
        expect(String(errors.mock.calls[0]?.[0])).toStartWith('[web] image proxy failed for /img/fandom/')
        expect(requests).toHaveLength(2)
    })

    test('log one line per upstream image a minute, however often it fails', async () => {
        const errors = silenceErrors()
        const { get } = proxyWith(() => Promise.reject(new TypeError('fetch failed')))

        for (let i = 0; i < 5; i++) await get(FAKER_PATH)
        await get(thumbnail(1))

        expect(errors.mock.calls.map((call) => String(call[0]))).toEqual([
            `[web] image proxy failed for ${FAKER_PATH}:`,
            `[web] image proxy failed for ${thumbnail(1)}:`,
        ])
    })

    test('a failed load is not kept: the next request that succeeds is served', async () => {
        silenceErrors()
        let fail = true
        const { get } = proxyWith(() => (fail ? Promise.reject(new TypeError('fetch failed')) : Promise.resolve(image())))

        const failed = await get(FAKER_PATH)
        fail = false
        const served = await get(FAKER_PATH)

        expect(failed.status).toBe(502)
        expect(served.status).toBe(200)
        expect(new Uint8Array(await served.arrayBuffer())).toEqual(WEBP_BYTES)
    })
})

describe('body size cap', () => {
    function streamed(size: number): ReadableStream<Uint8Array> {
        let sent = 0
        return new ReadableStream<Uint8Array>({
            pull(controller) {
                const chunk = Math.min(256 * 1024, size - sent)
                if (chunk <= 0) return controller.close()
                sent += chunk
                controller.enqueue(new Uint8Array(chunk))
            },
        })
    }

    test('accept a body of exactly 3 MiB, announced or not', async () => {
        const announced = await proxyWith(() =>
            Promise.resolve(image(new Uint8Array(MAX_BODY), 'image/webp', { headers: { 'Content-Length': String(MAX_BODY) } })),
        ).get(FAKER_PATH)
        const unannounced = await proxyWith(() => Promise.resolve(image(streamed(MAX_BODY)))).get(FAKER_PATH)

        expect(announced.status).toBe(200)
        expect((await announced.arrayBuffer()).byteLength).toBe(MAX_BODY)
        expect(unannounced.status).toBe(200)
        expect((await unannounced.arrayBuffer()).byteLength).toBe(MAX_BODY)
    })

    test('refuse a body one byte over 3 MiB that announces its size, before reading it', async () => {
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
            Promise.resolve(image(body, 'image/webp', { headers: { 'Content-Length': String(MAX_BODY + 1) } })),
        ).get(FAKER_PATH)

        expect(res.status).toBe(502)
        expect(pulled).toBe(false)
    })

    test('stop reading a body that grows one byte past 3 MiB without announcing its size', async () => {
        silenceErrors()
        const res = await proxyWith(() => Promise.resolve(image(streamed(MAX_BODY + 1)))).get(FAKER_PATH)

        expect(res.status).toBe(502)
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

    test('at most six thumbnails are fetched at once', async () => {
        const counter = inFlightCounter()
        const { get } = proxyWith(counter.fetch)

        const responses = await Promise.all(Array.from({ length: 12 }, (_, i) => get(thumbnail(i))))

        expect(responses.every((r) => r.status === 200)).toBe(true)
        expect(counter.peak).toBe(6)
    })

    // The largest paints get a lane of their own: a burst of thumbnails cannot hold them up, and
    // they cannot run more large fetches and transcodes at once than the container can take.
    test('at most two hero photos and splashes are loaded at once, in a lane apart from the thumbnails', async () => {
        const heroes = inFlightCounter()
        const thumbnails = inFlightCounter()
        const { get } = proxyWith((request) => (request.url.endsWith('/640') ? heroes.fetch() : thumbnails.fetch()))

        const responses = await Promise.all([
            ...Array.from({ length: 8 }, (_, i) => get(hero(i))),
            ...Array.from({ length: 12 }, (_, i) => get(thumbnail(i))),
        ])

        expect(responses.every((r) => r.status === 200)).toBe(true)
        expect(heroes.peak).toBe(2)
        expect(thumbnails.peak).toBe(6)
    })

    test('queued loads beyond the lane all complete, never more than the lane at once, even when some fail', async () => {
        silenceErrors()
        let calls = 0
        const counter = inFlightCounter(() => {
            calls += 1
            return calls % 3 === 0 ? Promise.reject(new TypeError('fetch failed')) : Promise.resolve(image())
        })
        const { get } = proxyWith(counter.fetch)

        const responses = await Promise.all(Array.from({ length: 20 }, (_, i) => get(thumbnail(i))))
        const statuses = responses.map((r) => r.status)

        expect(statuses.filter((s) => s === 502)).toHaveLength(6)
        expect(statuses.filter((s) => s === 200)).toHaveLength(14)
        expect(counter.peak).toBe(6)
    })

    test('a lane queues at most 50 loads; the next is turned away with a 503 without reaching upstream', async () => {
        silenceErrors()
        const { get, requests } = proxyWith(hangUntilAborted, { upstreamTimeoutMs: 200 })

        const pending = Array.from({ length: 52 }, (_, i) => get(hero(i)))
        const turnedAway = await get(hero(99))
        const thumbnailMeanwhile = proxyWith()
        await Promise.all(pending)

        expect(turnedAway.status).toBe(503)
        expect(requests.map((r) => r.url)).not.toContain(`${WIKI}/5/5a/Player_99.png/revision/latest/scale-to-width-down/640`)
        expect((await thumbnailMeanwhile.get(thumbnail(1))).status).toBe(200)
    })

    test.each<[string, FetchImage]>([
        ['fetch errors', () => Promise.reject(new TypeError('fetch failed'))],
        ['bodies over the cap', () => Promise.resolve(image(new Uint8Array(MAX_BODY + 1)))],
        ['error statuses', () => Promise.resolve(new Response('busy', { status: 500 }))],
    ])('every slot comes back after %s', async (_case, failure) => {
        silenceErrors()
        let failing = true
        const counter = inFlightCounter()
        const { get } = proxyWith((request) => (failing ? failure(request) : counter.fetch()))

        const failed = await Promise.all(Array.from({ length: 7 }, (_, i) => get(thumbnail(i))))
        failing = false
        const served = await Promise.all(Array.from({ length: 7 }, (_, i) => get(thumbnail(100 + i))))

        expect(failed.every((r) => r.status === 502)).toBe(true)
        expect(served.every((r) => r.status === 200)).toBe(true)
        expect(counter.peak).toBe(6)
    })

    test('every slot comes back after splashes that fail to transcode', async () => {
        silenceErrors()
        const jpeg = await splashJpeg()
        let broken = true
        const { get } = proxyWith(() => Promise.resolve(image(broken ? 'not a jpeg' : jpeg, 'image/jpeg')))

        const failed = await Promise.all(['Ahri', 'Akali', 'Annie'].map((id) => get(`/img/splash/${id}_0.webp`)))
        broken = false
        const served = await Promise.all(['Ashe', 'Azir', 'Bard'].map((id) => get(`/img/splash/${id}_0.webp`)))

        expect(failed.every((r) => r.status === 502)).toBe(true)
        expect(served.every((r) => r.status === 200)).toBe(true)
    })

    test('a hung upstream is cut off at the deadline with a 502, and its slot serves the next request', async () => {
        silenceErrors()
        let hang = true
        const counter = inFlightCounter()
        const { get } = proxyWith((request) => (hang ? hangUntilAborted(request) : counter.fetch()), { upstreamTimeoutMs: 50 })

        const hung = await Promise.all(Array.from({ length: 6 }, (_, i) => get(thumbnail(i))))
        hang = false
        const served = await Promise.all(Array.from({ length: 7 }, (_, i) => get(thumbnail(100 + i))))

        expect(hung.map((r) => [r.status, r.headers.get('Cache-Control')])).toEqual(Array.from({ length: 6 }, () => [502, 'no-store']))
        expect(served.every((r) => r.status === 200)).toBe(true)
        expect(counter.peak).toBe(6)
    })

    // The deadline starts before the wait for a slot, so a load stuck behind upstreams that never
    // answer still gets its answer in time, and gives back no slot it never held.
    test('the deadline covers the wait for a slot, and a load that timed out in the queue takes nothing', async () => {
        silenceErrors()
        const release: (() => void)[] = []
        let stuck = true
        const counter = inFlightCounter()
        const { get } = proxyWith(
            () => (stuck ? new Promise<Response>((resolve) => release.push(() => resolve(image()))) : counter.fetch()),
            { upstreamTimeoutMs: 50 },
        )

        const holders = [get(hero(0)), get(hero(1))]
        const queued = await get(hero(2))
        stuck = false
        release.forEach((resume) => resume())
        await Promise.all(holders)
        const later = await Promise.all(Array.from({ length: 5 }, (_, i) => get(hero(10 + i))))

        expect(queued.status).toBe(502)
        expect(later.every((r) => r.status === 200)).toBe(true)
        expect(counter.peak).toBe(2)
    })
})

describe('memory cache', () => {
    beforeEach(() => {
        jest.useFakeTimers()
        jest.advanceTimersByTime(1)
    })
    afterEach(() => {
        jest.useRealTimers()
    })

    test('keeps a thumbnail for an hour', async () => {
        const { get, requests } = proxyWith()

        await get(FAKER_PATH)
        jest.advanceTimersByTime(59 * 60_000)
        await get(FAKER_PATH)
        expect(requests).toHaveLength(1)

        jest.advanceTimersByTime(2 * 60_000)
        await get(FAKER_PATH)
        expect(requests).toHaveLength(2)
    })

    // A transcoded splash costs far more to make again than a thumbnail costs to fetch.
    test('keeps a splash for a day', async () => {
        const jpeg = await splashJpeg()
        const { get, requests } = proxyWith(() => Promise.resolve(image(jpeg, 'image/jpeg')))

        await get(AHRI_PATH)
        jest.advanceTimersByTime(23 * 60 * 60_000)
        await get(AHRI_PATH)
        expect(requests).toHaveLength(1)

        jest.advanceTimersByTime(2 * 60 * 60_000)
        await get(AHRI_PATH)
        expect(requests).toHaveLength(2)
    })

    test('holds at most 16 MiB of images, dropping the least recently used', async () => {
        const { get, requests } = proxyWith(() => Promise.resolve(image(new Uint8Array(MAX_BODY))))

        for (let i = 0; i < 6; i++) await get(thumbnail(i))
        await get(thumbnail(0))

        expect(requests).toHaveLength(7)
    })
})

describe('champion splashes', () => {
    test("are Data Dragon's splash resized to 1280px and re-encoded as a WebP at quality 50", async () => {
        const jpeg = await splashJpeg()
        const { get, requests } = proxyWith(() => Promise.resolve(image(jpeg, 'image/jpeg')))

        const res = await get(AHRI_PATH)
        const body = new Uint8Array(await res.arrayBuffer())
        const expected = await sharp(jpeg).resize({ width: 1280, withoutEnlargement: true }).webp({ quality: 50 }).toBuffer()

        expect(requests[0]?.url).toBe(AHRI_UPSTREAM)
        expect(res.headers.get('Content-Type')).toBe('image/webp')
        expect((await sharp(body).metadata()).width).toBe(1280)
        expect(body).toEqual(new Uint8Array(expected))
        expect(body.byteLength).toBeLessThan(jpeg.byteLength)
    })

    test('are never enlarged', async () => {
        const small = await sharp({ create: { width: 640, height: 360, channels: 3, background: '#336699' } })
            .jpeg()
            .toBuffer()
        const res = await proxyWith(() => Promise.resolve(image(new Uint8Array(small), 'image/jpeg'))).get(AHRI_PATH)

        expect((await sharp(new Uint8Array(await res.arrayBuffer())).metadata()).width).toBe(640)
    })

    test('answer 502 when the upstream bytes are not a decodable image', async () => {
        const errors = silenceErrors()
        const res = await proxyWith(() => Promise.resolve(image('not a jpeg', 'image/jpeg'))).get(AHRI_PATH)

        expect(res.status).toBe(502)
        expect(String(errors.mock.calls[0]?.[0])).toStartWith(`[web] image proxy failed for ${AHRI_PATH}`)
    })

    test('answer 502 when sharp cannot be loaded, while wiki images keep working', async () => {
        silenceErrors()
        const jpeg = await splashJpeg()
        const { get } = proxyWith((request) => Promise.resolve(request.url.startsWith(WIKI) ? image() : image(jpeg, 'image/jpeg')), {
            loadSharp: () => Promise.reject(new Error('Could not load the "sharp" module')),
        })

        expect((await get(AHRI_PATH)).status).toBe(502)
        expect((await get(FAKER_PATH)).status).toBe(200)
    })

    // The container's memory limit is small: libvips' operation cache and a worker thread per
    // core would hold memory outside the proxy's own byte-bounded cache.
    test('run sharp without its cache and on one thread', async () => {
        const jpeg = await splashJpeg()
        await proxyWith(() => Promise.resolve(image(jpeg, 'image/jpeg'))).get(AHRI_PATH)

        expect(sharp.cache().memory.max).toBe(0)
        expect(sharp.cache().items.max).toBe(0)
        expect(sharp.concurrency()).toBe(1)
    })
})
