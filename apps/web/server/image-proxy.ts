import { Semaphore, withTimeout } from 'es-toolkit'
import type { Context, Handler } from 'hono'
import { LRUCache } from 'lru-cache'
import { HERO_IMAGE_WIDTH, imageUpstream, type ImageUpstream } from '../src/lib/image-proxy-paths.ts'

const UPSTREAM_TIMEOUT_MS = 8000
const MAX_UPSTREAM_BYTES = 3 * 1024 * 1024
// The web container runs in 192 MiB; this cache is the bulk of what the proxy keeps.
const MEMORY_CACHE_BYTES = 16 * 1024 * 1024
const HOUR_MS = 60 * 60 * 1000
const THUMBNAIL_TTL_MS = HOUR_MS
// A transcoded splash costs far more to make again than a thumbnail costs to fetch.
const SPLASH_TTL_MS = 24 * HOUR_MS
// One container serves the whole site: a cold edge or a burst of distinct images must queue
// here rather than open unbounded upstream connections and sharp jobs at once. The largest
// paints (hero photos, splashes) have a lane of their own so thumbnails cannot hold them up,
// and a narrow one because they are the large fetches and the sharp jobs.
const HERO_SLOTS = 2
const THUMBNAIL_SLOTS = 6
const MAX_QUEUED_PER_LANE = 50
const RETRY_AFTER_SECONDS = '5'
const SPLASH_WIDTH = 1280
// The splash is shown at 40 % opacity under a gradient, where quality 50 looks the same as 70.
const SPLASH_QUALITY = 50
const MAX_INPUT_PIXELS = 25_000_000
// Raster only: an SVG or HTML body served from prosbase.com could run script on the site's origin.
const SERVED_TYPES = new Set(['image/webp', 'image/png', 'image/jpeg', 'image/gif', 'image/avif'])
const USER_AGENT = 'Prosbase image proxy (+https://prosbase.com)'
const LOG_INTERVAL_MS = 60_000

// A wiki upload can be vandalised and reverted, and cb does not pin a revision (revision/latest is
// whatever the wiki holds now), so no wiki image is immutable: 30 days with a cache-buster, a day
// without one, bound how long a bad one lingers.
const CACHE_WIKI_BUSTED = 'public, max-age=2592000, stale-while-revalidate=86400'
const CACHE_WIKI_UNBUSTED = 'public, max-age=86400, stale-while-revalidate=86400'
const CACHE_SPLASH = 'public, max-age=604800, stale-while-revalidate=86400'
// Cheap for Cloudflare to absorb probing of paths the proxy will never serve.
const CACHE_UNSERVED_PATH = 'public, max-age=3600'
const CACHE_UPSTREAM_MISSING = 'public, max-age=300'

type Sharp = (typeof import('sharp'))['default']

export interface ImageProxyOptions {
    fetchImage?: (request: Request) => Promise<Response>
    loadSharp?: () => Promise<Sharp>
    upstreamTimeoutMs?: number
}

interface ProxiedImage {
    body: Uint8Array<ArrayBuffer>
    type: string
}

class UpstreamMissing extends Error {}

class LaneFull extends Error {
    constructor(readonly lane: string) {
        super(`image proxy ${lane} queue is full`)
    }
}

// A semaphore that also refuses to queue without bound: past MAX_QUEUED_PER_LANE waiting loads a
// request is turned away at once, so a flood cannot pile up memory and sockets behind the slots.
class Lane {
    private readonly slots: Semaphore
    private waiting = 0

    constructor(
        readonly name: string,
        capacity: number,
    ) {
        this.slots = new Semaphore(capacity)
    }

    async run<T>(job: () => Promise<T>): Promise<T> {
        if (this.slots.available === 0 && this.waiting >= MAX_QUEUED_PER_LANE) throw new LaneFull(this.name)
        this.waiting += 1
        try {
            await this.slots.acquire()
        } finally {
            this.waiting -= 1
        }
        try {
            return await job()
        } finally {
            this.slots.release()
        }
    }
}

// Loaded on the first splash rather than at startup: a broken native module then costs splash
// images their 502, not the whole site its boot.
async function importSharp(): Promise<Sharp> {
    const sharp = (await import('sharp')).default
    // libvips' operation cache and a worker thread per core would hold memory outside the
    // proxy's own byte-bounded cache, in a container with little to spare; the lanes already
    // bound how many images are transcoded at once.
    sharp.cache(false)
    sharp.concurrency(1)
    return sharp
}

function servedType(response: Response): string {
    const type = (response.headers.get('Content-Type') ?? '').split(';')[0]?.trim().toLowerCase() ?? ''
    if (!SERVED_TYPES.has(type)) throw new Error(`upstream content type "${type}" is not a served image type`)
    return type
}

// fetch has no response size limit and Content-Length may be missing, so the body is counted
// as it streams in and the read stops as soon as it passes the cap.
async function readCapped(response: Response): Promise<Uint8Array<ArrayBuffer>> {
    if (Number(response.headers.get('Content-Length')) > MAX_UPSTREAM_BYTES) {
        throw new Error(`upstream body announced over ${MAX_UPSTREAM_BYTES} bytes`)
    }
    const reader = response.body?.getReader()
    const chunks: Uint8Array[] = []
    let size = 0
    for (let read = await reader?.read(); read && !read.done; read = await reader?.read()) {
        size += read.value.byteLength
        if (size > MAX_UPSTREAM_BYTES) {
            await reader?.cancel()
            throw new Error(`upstream body over ${MAX_UPSTREAM_BYTES} bytes`)
        }
        chunks.push(read.value)
    }
    if (size === 0) throw new Error('upstream body is empty')
    return Buffer.concat(chunks)
}

// Data Dragon answers a file it does not have with 403 and an XML error rather than 404. On
// Fandom a 403 or 429 means the proxy itself is being refused, which is a failure to report.
function isMissing(upstream: ImageUpstream, status: number): boolean {
    return status === 404 || (upstream.source === 'splash' && status === 403)
}

function cacheControl(upstream: ImageUpstream): string {
    if (upstream.source === 'splash') return CACHE_SPLASH
    return upstream.cacheBusted ? CACHE_WIKI_BUSTED : CACHE_WIKI_UNBUSTED
}

export function createImageProxy({
    fetchImage = fetch,
    loadSharp = importSharp,
    upstreamTimeoutMs = UPSTREAM_TIMEOUT_MS,
}: ImageProxyOptions = {}): Handler {
    const heroLane = new Lane('hero', HERO_SLOTS)
    const thumbnailLane = new Lane('thumbnail', THUMBNAIL_SLOTS)
    let sharpModule: Promise<Sharp> | undefined

    function laneFor(upstream: ImageUpstream): Lane {
        return upstream.source === 'splash' || upstream.width === HERO_IMAGE_WIDTH ? heroLane : thumbnailLane
    }

    async function transcodeSplash(input: Uint8Array<ArrayBuffer>): Promise<ProxiedImage> {
        sharpModule ??= loadSharp()
        const sharp = await sharpModule
        const body = await sharp(input, { limitInputPixels: MAX_INPUT_PIXELS })
            .resize({ width: SPLASH_WIDTH, withoutEnlargement: true })
            .webp({ quality: SPLASH_QUALITY })
            .toBuffer()
        return { body: new Uint8Array(body), type: 'image/webp' }
    }

    async function fetchUpstream(upstream: ImageUpstream, signal: AbortSignal): Promise<ProxiedImage> {
        // A load that waited out its deadline in the queue gives its slot straight back.
        signal.throwIfAborted()
        const response = await fetchImage(
            new Request(upstream.url, {
                headers: { Accept: 'image/webp', 'User-Agent': USER_AGENT },
                redirect: 'error',
                signal,
            }),
        )
        if (isMissing(upstream, response.status)) throw new UpstreamMissing()
        if (!response.ok) throw new Error(`upstream status ${response.status}`)

        const type = servedType(response)
        const body = await readCapped(response)
        return upstream.source === 'splash' ? await transcodeSplash(body) : { body, type }
    }

    // One deadline from before the wait for a slot, over the fetch and the transcode. The fetch
    // is aborted at it; a transcode under way finishes and frees its slot, but nobody waits for it.
    function load(upstream: ImageUpstream, cacheSignal: AbortSignal): Promise<ProxiedImage> {
        const signal = AbortSignal.any([cacheSignal, AbortSignal.timeout(upstreamTimeoutMs)])
        return withTimeout(() => laneFor(upstream).run(() => fetchUpstream(upstream, signal)), upstreamTimeoutMs)
    }

    // Keyed by the upstream URL, so every path that decodes to one image shares one entry, and
    // concurrent misses for it share one fetch. A failed load is not stored.
    const images = new LRUCache<string, ProxiedImage, { upstream: ImageUpstream }>({
        maxSize: MEMORY_CACHE_BYTES,
        sizeCalculation: (image) => image.body.byteLength,
        ttl: THUMBNAIL_TTL_MS,
        fetchMethod: (_url, _stale, { signal, context }) => load(context.upstream, signal),
    })

    // An upstream that is down fails every request for its images; one line a minute per image
    // (or per full lane) says so without flooding the log.
    const recentlyLogged = new LRUCache<string, true>({ max: 1000, ttl: LOG_INTERVAL_MS })
    function logOnce(key: string, message: string, error: unknown): void {
        if (recentlyLogged.has(key)) return
        recentlyLogged.set(key, true)
        console.error(message, error)
    }

    function answer(c: Context, status: 200 | 404 | 502 | 503, cacheControlValue: string, image?: ProxiedImage): Response {
        c.header('Cache-Control', cacheControlValue)
        c.header('Content-Security-Policy', "default-src 'none'")
        if (!image) return c.body(null, status)
        c.header('Content-Type', image.type)
        return c.body(image.body, status)
    }

    return async (c) => {
        const url = new URL(c.req.url)
        const upstream = imageUpstream(`${url.pathname}${url.search}`)
        if (!upstream) return answer(c, 404, CACHE_UNSERVED_PATH)

        try {
            const ttl = upstream.source === 'splash' ? SPLASH_TTL_MS : THUMBNAIL_TTL_MS
            const image = await images.fetch(upstream.url, { context: { upstream }, ttl })
            if (!image) throw new Error('image cache returned nothing')
            return answer(c, 200, cacheControl(upstream), image)
        } catch (error) {
            if (error instanceof UpstreamMissing) return answer(c, 404, CACHE_UPSTREAM_MISSING)
            if (error instanceof LaneFull) {
                logOnce(`lane:${error.lane}`, `[web] image proxy turned ${url.pathname} away:`, error)
                c.header('Retry-After', RETRY_AFTER_SECONDS)
                return answer(c, 503, 'no-store')
            }
            logOnce(upstream.url, `[web] image proxy failed for ${url.pathname}:`, error)
            return answer(c, 502, 'no-store')
        }
    }
}
