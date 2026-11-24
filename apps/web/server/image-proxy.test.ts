import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, jest, setSystemTime, spyOn, test } from 'bun:test'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import sharp from 'sharp'

import { createApp } from './app.ts'
import { LaneFull } from './image-loader.ts'
import type { ImageProxyOptions } from './image-proxy.ts'

const WIKI = 'https://static.wikia.nocookie.net/lolesports_gamepedia_en/images'
const REVISION = '20221015004607'
const FAKER_PATH = '/img/fandom/5/5a/T1_Faker.png/w640.webp'
const FAKER_UPSTREAM = `${WIKI}/5/5a/T1_Faker.png/revision/latest/scale-to-width-down/640`
const AHRI_PATH = '/img/splash/Ahri_0.webp'
const AHRI_UPSTREAM = 'https://ddragon.leagueoflegends.com/cdn/img/champion/splash/Ahri_0.jpg'
const WEBP_BYTES = new Uint8Array([0x52, 0x49, 0x46, 0x46, 1, 2, 3, 4])
const MIB = 1024 * 1024
const HERO_MAX_BODY = 3 * MIB
const THUMBNAIL_MAX_BODY = 512 * 1024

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

    // Only the request that starts a load is its initiator; the others join it, and must still
    // answer with what the load found, or a missing image would turn into an uncacheable 502.
    test('concurrent requests for a missing image all answer 404', async () => {
        const { get, requests } = proxyWith(async () => {
            await Bun.sleep(5)
            return new Response('gone', { status: 404 })
        })

        const responses = await Promise.all([get(FAKER_PATH), get(FAKER_PATH)])

        expect(requests).toHaveLength(1)
        expect(responses.map((r) => [r.status, r.headers.get('Cache-Control')])).toEqual([
            [404, 'public, max-age=300'],
            [404, 'public, max-age=300'],
        ])
    })

    // Fetch's own body is discarded, not left for the garbage collector, when it is not read.
    test.each<[string, number, string]>([
        ['a missing image', 404, 'image/webp'],
        ['an error status', 500, 'image/webp'],
        ['a type it does not serve', 200, 'text/html'],
    ])('cancel the upstream body of %s', async (_case, status, type) => {
        silenceErrors()
        let cancelled = false
        const body = new ReadableStream(
            {
                cancel() {
                    cancelled = true
                },
            },
            { highWaterMark: 0 },
        )

        await proxyWith(() => Promise.resolve(new Response(body, { status, headers: { 'Content-Type': type } }))).get(FAKER_PATH)

        expect(cancelled).toBe(true)
    })

    // A connection reset after the headers errors the body, and cancelling an errored body rejects.
    test('a missing image is still a 404 when its body has already failed', async () => {
        const body = new ReadableStream({
            start(controller) {
                controller.error(new TypeError('connection reset'))
            },
        })

        const res = await proxyWith(() => Promise.resolve(new Response(body, { status: 404 }))).get(FAKER_PATH)

        expect([res.status, res.headers.get('Cache-Control')]).toEqual([404, 'public, max-age=300'])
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
                const chunk = Math.min(64 * 1024, size - sent)
                if (chunk <= 0) return controller.close()
                sent += chunk
                controller.enqueue(new Uint8Array(chunk))
            },
        })
    }

    function announced(size: number): Response {
        return image(new Uint8Array(size), 'image/webp', { headers: { 'Content-Length': String(size) } })
    }

    // A hero photo or a splash source can be large; a thumbnail never is, so a thumbnail lane full
    // of oversized bodies cannot hold much memory.
    test.each([
        ['a hero photo', FAKER_PATH, HERO_MAX_BODY],
        ['a thumbnail', thumbnail(1), THUMBNAIL_MAX_BODY],
    ])('accept %s body of exactly its lane cap, announced or not', async (_case, path, cap) => {
        const declared = await proxyWith(() => Promise.resolve(announced(cap))).get(path)
        const undeclared = await proxyWith(() => Promise.resolve(image(streamed(cap)))).get(path)

        expect(declared.status).toBe(200)
        expect((await declared.arrayBuffer()).byteLength).toBe(cap)
        expect(undeclared.status).toBe(200)
        expect((await undeclared.arrayBuffer()).byteLength).toBe(cap)
    })

    test.each([
        ['a hero photo', FAKER_PATH, HERO_MAX_BODY],
        ['a thumbnail', thumbnail(1), THUMBNAIL_MAX_BODY],
    ])('refuse %s body one byte over its lane cap that announces its size, before reading it', async (_case, path, cap) => {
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
            Promise.resolve(image(body, 'image/webp', { headers: { 'Content-Length': String(cap + 1) } })),
        ).get(path)

        expect(res.status).toBe(502)
        expect(pulled).toBe(false)
    })

    test.each([
        ['a hero photo', FAKER_PATH, HERO_MAX_BODY],
        ['a thumbnail', thumbnail(1), THUMBNAIL_MAX_BODY],
    ])('stop reading %s body that grows one byte past its lane cap without announcing its size', async (_case, path, cap) => {
        silenceErrors()
        const res = await proxyWith(() => Promise.resolve(image(streamed(cap + 1)))).get(path)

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

    test('at most sixteen thumbnails are fetched at once', async () => {
        const counter = inFlightCounter()
        const { get } = proxyWith(counter.fetch)

        const responses = await Promise.all(Array.from({ length: 40 }, (_, i) => get(thumbnail(i))))

        expect(responses.every((r) => r.status === 200)).toBe(true)
        expect(counter.peak).toBe(16)
    })

    // A leaderboard page shows about 60 distinct avatars and logos; on a cold edge every one of them
    // reaches the proxy at once and must be queued, not turned away.
    test('a cold page of 60 distinct thumbnails is served in full at a realistic upstream delay', async () => {
        let calls = 0
        const { get } = proxyWith(async () => {
            calls += 1
            await Bun.sleep(50 + ((calls * 37) % 150))
            return image()
        })

        const responses = await Promise.all(Array.from({ length: 60 }, (_, i) => get(thumbnail(i))))

        expect(responses.filter((r) => r.status === 503)).toHaveLength(0)
        expect(responses.filter((r) => r.status === 502)).toHaveLength(0)
        expect(responses.filter((r) => r.status === 200)).toHaveLength(60)
    })

    // The largest paints get a lane of their own: a burst of thumbnails cannot hold them up, and
    // they cannot run more large fetches and transcodes at once than the container can take.
    test('at most two hero photos and splashes are loaded at once, in a lane apart from the thumbnails', async () => {
        const heroes = inFlightCounter()
        const thumbnails = inFlightCounter()
        const { get } = proxyWith((request) => (request.url.endsWith('/640') ? heroes.fetch() : thumbnails.fetch()))

        const responses = await Promise.all([
            ...Array.from({ length: 8 }, (_, i) => get(hero(i))),
            ...Array.from({ length: 40 }, (_, i) => get(thumbnail(i))),
        ])

        expect(responses.every((r) => r.status === 200)).toBe(true)
        expect(heroes.peak).toBe(2)
        expect(thumbnails.peak).toBe(16)
    })

    test('queued loads beyond the lane all complete, never more than the lane at once, even when some fail', async () => {
        silenceErrors()
        let calls = 0
        const counter = inFlightCounter(() => {
            calls += 1
            return calls % 3 === 0 ? Promise.reject(new TypeError('fetch failed')) : Promise.resolve(image())
        })
        const { get } = proxyWith(counter.fetch)

        const responses = await Promise.all(Array.from({ length: 48 }, (_, i) => get(thumbnail(i))))
        const statuses = responses.map((r) => r.status)

        expect(statuses.filter((s) => s === 502)).toHaveLength(16)
        expect(statuses.filter((s) => s === 200)).toHaveLength(32)
        expect(counter.peak).toBe(16)
    })

    test('the hero lane queues at most 50 loads; the next is turned away with a 503, without reaching upstream', async () => {
        const errors = silenceErrors()
        const { get, requests } = proxyWith(hangUntilAborted, { upstreamTimeoutMs: 200 })

        const pending = Array.from({ length: 52 }, (_, i) => get(hero(i)))
        const turnedAway = await get(hero(99))
        const thumbnailMeanwhile = proxyWith()
        await Promise.all(pending)

        expect(turnedAway.status).toBe(503)
        expect(requests.map((r) => r.url)).not.toContain(`${WIKI}/5/5a/Player_99.png/revision/latest/scale-to-width-down/640`)
        expect((await thumbnailMeanwhile.get(thumbnail(1))).status).toBe(200)
        expect(errors.mock.calls.map((call) => String(call[0]))).toContain(
            `[web] image proxy hero lane is full (50 queued), turning ${hero(99)} away:`,
        )
    })

    test('the thumbnail lane queues at most 256 loads; the next is turned away with a 503', async () => {
        silenceErrors()
        const { get } = proxyWith(hangUntilAborted, { upstreamTimeoutMs: 300 })

        const pending = Array.from({ length: 16 + 256 }, (_, i) => get(thumbnail(i)))
        const turnedAway = await get(thumbnail(999))
        await Promise.all(pending)

        expect(turnedAway.status).toBe(503)
    })

    test('concurrent requests for one image behind a full lane all answer 503', async () => {
        silenceErrors()
        const { get } = proxyWith(hangUntilAborted, { upstreamTimeoutMs: 200 })

        const pending = Array.from({ length: 52 }, (_, i) => get(hero(i)))
        const turnedAway = await Promise.all([get(hero(99)), get(hero(99))])
        await Promise.all(pending)

        expect(turnedAway.map((r) => [r.status, r.headers.get('Retry-After')])).toEqual([
            [503, '5'],
            [503, '5'],
        ])
    })

    // The copy is the right image, only possibly out of date: under load it beats a 503.
    test('a full lane serves the kept copy of an image it already has, for five minutes', async () => {
        const errors = silenceErrors()
        let hang = false
        const { get } = proxyWith((request) => (hang ? hangUntilAborted(request) : Promise.resolve(image())), { upstreamTimeoutMs: 200 })
        await get(hero(99))
        const uploadedLater = new Date(Date.now() + 60_000)
        setSystemTime(uploadedLater)
        restoreAfterTest.push(() => setSystemTime())
        const newerRevision = uploadedLater.toISOString().replace(/\D/g, '').slice(0, 14)
        hang = true
        const pending = Array.from({ length: 52 }, (_, i) => get(hero(i)))
        const res = await get(`${hero(99)}?cb=${newerRevision}`)
        await Promise.all(pending)

        expect(res.status).toBe(200)
        expect(res.headers.get('Cache-Control')).toBe('public, max-age=300')
        const kept = errors.mock.calls.find(
            (call) => String(call[0]) === `[web] image proxy failed for ${hero(99)}, serving the copy it kept:`,
        )
        // LaneFull, not a TimeoutError: the lane turned it away at once instead of after its deadline.
        expect(kept?.[1]).toBeInstanceOf(LaneFull)
    })

    test.each<[string, FetchImage]>([
        ['fetch errors', () => Promise.reject(new TypeError('fetch failed'))],
        ['bodies over the cap', () => Promise.resolve(image(new Uint8Array(THUMBNAIL_MAX_BODY + 1)))],
        ['error statuses', () => Promise.resolve(new Response('busy', { status: 500 }))],
    ])('every slot comes back after %s', async (_case, failure) => {
        silenceErrors()
        let failing = true
        const counter = inFlightCounter()
        const { get } = proxyWith((request) => (failing ? failure(request) : counter.fetch()))

        const failed = await Promise.all(Array.from({ length: 17 }, (_, i) => get(thumbnail(i))))
        failing = false
        const served = await Promise.all(Array.from({ length: 17 }, (_, i) => get(thumbnail(100 + i))))

        expect(failed.every((r) => r.status === 502)).toBe(true)
        expect(served.every((r) => r.status === 200)).toBe(true)
        expect(counter.peak).toBe(16)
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

        const hung = await Promise.all(Array.from({ length: 16 }, (_, i) => get(thumbnail(i))))
        hang = false
        const served = await Promise.all(Array.from({ length: 17 }, (_, i) => get(thumbnail(100 + i))))

        expect(hung.map((r) => [r.status, r.headers.get('Cache-Control')])).toEqual(Array.from({ length: 16 }, () => [502, 'no-store']))
        expect(served.every((r) => r.status === 200)).toBe(true)
        expect(counter.peak).toBe(16)
    })

    // The deadline starts before the wait for a slot, so a load stuck behind upstreams that never
    // answer still gets its answer in time, and gives back no slot it never held.
    test('the deadline covers the wait for a slot, and a load that timed out in the queue takes nothing', async () => {
        silenceErrors()
        const release: (() => void)[] = []
        let stuck = true
        const counter = inFlightCounter()
        const { get, requests } = proxyWith(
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
        expect(requests.map((r) => r.url)).not.toContain(`${WIKI}/5/5a/Player_2.png/revision/latest/scale-to-width-down/640`)
        expect(later.every((r) => r.status === 200)).toBe(true)
        expect(counter.peak).toBe(2)
    })
})

// A cb in the public URL changes when the wiki gets a new upload. The cached copy is keyed without
// it, so a made-up cb cannot mint entries, but a real new one must not be answered with old bytes.
describe('revisions', () => {
    const NEW_REVISION = '20260114000000'

    function versioned() {
        let version = 0
        return proxyWith(() => {
            version += 1
            return Promise.resolve(image(new Uint8Array([version])))
        })
    }

    async function bytes(res: Response): Promise<number[]> {
        return [...new Uint8Array(await res.arrayBuffer())]
    }

    afterEach(() => {
        setSystemTime()
    })

    test('a newer revision whose refetch finds the image deleted answers 404 and drops the copy', async () => {
        silenceErrors()
        setSystemTime(new Date('2026-01-10T00:00:00Z'))
        let mode: 'ok' | 'missing' | 'down' = 'ok'
        const { get } = proxyWith(() =>
            mode === 'ok'
                ? Promise.resolve(image())
                : mode === 'missing'
                  ? Promise.resolve(new Response('gone', { status: 404 }))
                  : Promise.reject(new TypeError('fetch failed')),
        )

        await get(FAKER_PATH)
        setSystemTime(new Date('2026-01-15T00:00:00Z'))
        mode = 'missing'
        const res = await get(`${FAKER_PATH}?cb=${NEW_REVISION}`)
        mode = 'down'
        const later = await get(FAKER_PATH)

        expect([res.status, res.headers.get('Cache-Control')]).toEqual([404, 'public, max-age=300'])
        expect(later.status).toBe(502)
    })

    test('a revision newer than the cached copy fetches the image again, once, and every path then gets the new bytes', async () => {
        setSystemTime(new Date('2026-01-10T00:00:00Z'))
        const { get, requests } = versioned()
        await get(FAKER_PATH)

        setSystemTime(new Date('2026-01-15T00:00:00Z'))
        const updated = await get(`${FAKER_PATH}?cb=${NEW_REVISION}`)
        const again = await get(`${FAKER_PATH}?cb=${NEW_REVISION}`)
        const plain = await get(FAKER_PATH)

        expect(requests.map((r) => r.url)).toEqual([FAKER_UPSTREAM, `${FAKER_UPSTREAM}?cb=${NEW_REVISION}`])
        expect([await bytes(updated), await bytes(again), await bytes(plain)]).toEqual([[2], [2], [2]])
    })

    test('a revision older than the cached copy is served from memory', async () => {
        setSystemTime(new Date('2026-01-15T00:00:00Z'))
        const { get, requests } = versioned()
        await get(FAKER_PATH)

        const older = await get(`${FAKER_PATH}?cb=${NEW_REVISION}`)

        expect(requests).toHaveLength(1)
        expect(await bytes(older)).toEqual([1])
    })

    // Up to a day ahead is accepted for clock skew, but a revision from the future is no evidence
    // of an upload this server has missed, so it cannot force a fetch.
    test('a revision ahead of the clock is served from memory', async () => {
        setSystemTime(new Date('2026-01-14T00:00:00Z'))
        const { get, requests } = versioned()
        await get(FAKER_PATH)

        setSystemTime(new Date('2026-01-14T12:00:00Z'))
        const ahead = await get(`${FAKER_PATH}?cb=20260114230000`)

        expect(ahead.status).toBe(200)
        expect(requests).toHaveLength(1)
    })

    test('a revision more than a day ahead is a 404 that reaches no upstream', async () => {
        setSystemTime(new Date('2026-01-14T00:00:00Z'))
        const { get, requests } = versioned()

        const res = await get(`${FAKER_PATH}?cb=20260115000001`)

        expect(res.status).toBe(404)
        expect(res.headers.get('Cache-Control')).toBe('public, max-age=3600')
        expect(requests).toHaveLength(0)
    })

    test('a refresh that fails keeps serving the cached copy', async () => {
        silenceErrors()
        setSystemTime(new Date('2026-01-10T00:00:00Z'))
        let failing = false
        const { get, requests } = proxyWith(() => (failing ? Promise.reject(new TypeError('fetch failed')) : Promise.resolve(image())))
        await get(FAKER_PATH)

        setSystemTime(new Date('2026-01-15T00:00:00Z'))
        failing = true
        const res = await get(`${FAKER_PATH}?cb=${NEW_REVISION}`)

        expect(requests).toHaveLength(2)
        expect(res.status).toBe(200)
        expect(new Uint8Array(await res.arrayBuffer())).toEqual(WEBP_BYTES)
        expect(res.headers.get('Cache-Control')).toBe('public, max-age=300')
    })

    test('concurrent requests during an outage all get the cached copy', async () => {
        silenceErrors()
        setSystemTime(new Date('2026-01-10T00:00:00Z'))
        let failing = false
        const { get, requests } = proxyWith(async () => {
            if (!failing) return image()
            await Bun.sleep(5)
            throw new TypeError('fetch failed')
        })
        await get(FAKER_PATH)

        setSystemTime(new Date('2026-01-15T00:00:00Z'))
        failing = true
        const responses = await Promise.all([get(`${FAKER_PATH}?cb=${NEW_REVISION}`), get(`${FAKER_PATH}?cb=${NEW_REVISION}`)])

        expect(requests).toHaveLength(2)
        expect(responses.map((r) => [r.status, r.headers.get('Cache-Control')])).toEqual([
            [200, 'public, max-age=300'],
            [200, 'public, max-age=300'],
        ])
    })

    // lru-cache shares one refetch among concurrent forced fetches of a key.
    test('concurrent requests with one newer revision refetch the image once', async () => {
        setSystemTime(new Date('2026-01-10T00:00:00Z'))
        const { get, requests } = versioned()
        await get(FAKER_PATH)

        setSystemTime(new Date('2026-01-15T00:00:00Z'))
        const responses = await Promise.all([get(`${FAKER_PATH}?cb=${NEW_REVISION}`), get(`${FAKER_PATH}?cb=${NEW_REVISION}`)])

        expect(requests).toHaveLength(2)
        expect(await Promise.all(responses.map(bytes))).toEqual([[2], [2]])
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

    test('keeps a wiki image for an hour', async () => {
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

    // An upstream that is down then costs a stale image rather than a broken one.
    test('serves an expired image when fetching it again fails', async () => {
        silenceErrors()
        let failing = false
        const { get, requests } = proxyWith(() => (failing ? Promise.reject(new TypeError('fetch failed')) : Promise.resolve(image())))

        await get(FAKER_PATH)
        jest.advanceTimersByTime(61 * 60_000)
        failing = true
        const res = await get(FAKER_PATH)

        expect(requests).toHaveLength(2)
        expect(res.status).toBe(200)
        expect(new Uint8Array(await res.arrayBuffer())).toEqual(WEBP_BYTES)
        expect(res.headers.get('Cache-Control')).toBe('public, max-age=300')
    })

    // Otherwise an upstream outage is answered from memory without a trace in the log.
    test('logs the failure when it serves the kept copy', async () => {
        const errors = silenceErrors()
        let failing = false
        const { get } = proxyWith(() => (failing ? Promise.reject(new TypeError('fetch failed')) : Promise.resolve(image())))

        await get(FAKER_PATH)
        jest.advanceTimersByTime(61 * 60_000)
        failing = true
        await get(FAKER_PATH)

        expect(errors.mock.calls.map((call) => String(call[0]))).toContain(
            `[web] image proxy failed for ${FAKER_PATH}, serving the copy it kept:`,
        )
    })

    // A deleted or taken-down upload must stop being served, not linger for as long as it is hot.
    test('drops an expired image the upstream no longer has, and answers 404', async () => {
        let missing = false
        const { get, requests } = proxyWith(() => Promise.resolve(missing ? new Response('gone', { status: 404 }) : image()))

        await get(FAKER_PATH)
        jest.advanceTimersByTime(61 * 60_000)
        missing = true
        const res = await get(FAKER_PATH)
        const again = await get(FAKER_PATH)

        expect(res.status).toBe(404)
        expect(res.headers.get('Cache-Control')).toBe('public, max-age=300')
        expect(again.status).toBe(404)
        expect(requests).toHaveLength(3)
    })

    // The dropped copy must not come back as an outage's fallback.
    test('a copy dropped for a 404 is not served again when the upstream then fails', async () => {
        silenceErrors()
        let mode: 'ok' | 'missing' | 'down' = 'ok'
        const { get } = proxyWith(() =>
            mode === 'ok'
                ? Promise.resolve(image())
                : mode === 'missing'
                  ? Promise.resolve(new Response('gone', { status: 404 }))
                  : Promise.reject(new TypeError('fetch failed')),
        )

        await get(FAKER_PATH)
        jest.advanceTimersByTime(61 * 60_000)
        mode = 'missing'
        expect((await get(FAKER_PATH)).status).toBe(404)
        mode = 'down'
        const res = await get(FAKER_PATH)

        expect([res.status, res.headers.get('Cache-Control')]).toEqual([502, 'no-store'])
    })

    // Fake timers hold Bun.sleep until they are advanced, so the refetch waits on a deferred the test releases.
    test('concurrent requests for an expired image the upstream deleted all answer 404', async () => {
        let missing = false
        const gate = Promise.withResolvers<void>()
        const { get, requests } = proxyWith(async () => {
            if (!missing) return image()
            await gate.promise
            return new Response('gone', { status: 404 })
        })

        await get(FAKER_PATH)
        jest.advanceTimersByTime(61 * 60_000)
        missing = true
        const both = Promise.all([get(FAKER_PATH), get(FAKER_PATH)])
        gate.resolve()
        const responses = await both

        expect(requests).toHaveLength(2)
        expect(responses.map((r) => [r.status, r.headers.get('Cache-Control')])).toEqual([
            [404, 'public, max-age=300'],
            [404, 'public, max-age=300'],
        ])
    })

    // Otherwise the edge would hold an outdated splash for its usual week.
    test('serves an expired splash for five minutes when loading it again fails', async () => {
        silenceErrors()
        const jpeg = await sharp({ create: { width: 64, height: 36, channels: 3, background: '#336699' } })
            .jpeg()
            .toBuffer()
        let failing = false
        const { get } = proxyWith(() =>
            failing ? Promise.reject(new TypeError('fetch failed')) : Promise.resolve(image(new Uint8Array(jpeg), 'image/jpeg')),
        )

        await get(AHRI_PATH)
        jest.advanceTimersByTime(25 * 60 * 60_000)
        failing = true
        const res = await get(AHRI_PATH)

        expect([res.status, res.headers.get('Cache-Control')]).toEqual([200, 'public, max-age=300'])
    })

    // A stored URL to a deleted upload, or an upstream refusing the proxy, must show in the log.
    test('logs an image the upstream does not have', async () => {
        const errors = silenceErrors()
        await proxyWith(() => Promise.resolve(new Response('gone', { status: 404 }))).get(FAKER_PATH)

        expect(errors.mock.calls.map((call) => String(call[0]))).toContain(`[web] image proxy upstream has no ${FAKER_PATH}:`)
    })

    // A listed champion's splash exists, so Data Dragon's 403 for it is more likely a refusal than a
    // deletion: the copy it has is kept rather than dropped.
    test('keeps an expired splash when Data Dragon then answers 403', async () => {
        silenceErrors()
        const jpeg = await sharp({ create: { width: 64, height: 36, channels: 3, background: '#336699' } })
            .jpeg()
            .toBuffer()
        let refused = false
        const { get } = proxyWith(() =>
            Promise.resolve(
                refused
                    ? new Response('<Error/>', { status: 403, headers: { 'Content-Type': 'application/xml' } })
                    : image(new Uint8Array(jpeg), 'image/jpeg'),
            ),
        )

        await get(AHRI_PATH)
        jest.advanceTimersByTime(25 * 60 * 60_000)
        refused = true
        const res = await get(AHRI_PATH)

        expect([res.status, res.headers.get('Cache-Control')]).toEqual([200, 'public, max-age=300'])
    })

    // Degraded (a kept copy) and broken (a 502) are logged apart, so the change between them shows.
    test('logs a 502 for an image even right after logging a kept copy of it', async () => {
        const errors = silenceErrors()
        let failing = false
        const { get } = proxyWith((request) =>
            failing && request.url.includes('T1_Faker')
                ? Promise.reject(new TypeError('fetch failed'))
                : Promise.resolve(image(new Uint8Array(HERO_MAX_BODY))),
        )

        await get(FAKER_PATH)
        jest.advanceTimersByTime(61 * 60_000)
        failing = true
        expect((await get(FAKER_PATH)).status).toBe(200)
        for (let i = 0; i < 6; i++) await get(hero(i))
        expect((await get(FAKER_PATH)).status).toBe(502)

        expect(errors.mock.calls.map((call) => String(call[0]))).toContain(`[web] image proxy failed for ${FAKER_PATH}:`)
    })

    test('holds at most 16 MiB of images, dropping the least recently used', async () => {
        const { get, requests } = proxyWith(() => Promise.resolve(image(new Uint8Array(HERO_MAX_BODY))))

        for (let i = 0; i < 6; i++) await get(hero(i))
        await get(hero(0))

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

    // A few KB of PNG can decode to a bitmap of hundreds of MB; the pixel limit refuses it before
    // libvips allocates it, in a container with 192 MiB.
    test('refuse a source of more than 25 megapixels, however small the file', async () => {
        silenceErrors()
        const bomb = await sharp({ create: { width: 5001, height: 5001, channels: 3, background: '#000000' } })
            .png({ compressionLevel: 9 })
            .toBuffer()
        expect(bomb.byteLength).toBeLessThan(200 * 1024)

        const res = await proxyWith(() => Promise.resolve(image(new Uint8Array(bomb), 'image/png'))).get(AHRI_PATH)

        expect(res.status).toBe(502)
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

    test('try loading sharp again on the next splash after a failed load', async () => {
        silenceErrors()
        const jpeg = await splashJpeg()
        let attempts = 0
        const { get } = proxyWith(() => Promise.resolve(image(jpeg, 'image/jpeg')), {
            loadSharp: () => {
                attempts += 1
                return attempts === 1 ? Promise.reject(new Error('Could not load the "sharp" module')) : Promise.resolve(sharp)
            },
        })

        expect((await get(AHRI_PATH)).status).toBe(502)
        expect((await get('/img/splash/Akali_0.webp')).status).toBe(200)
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
