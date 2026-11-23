import { Semaphore, withTimeout } from 'es-toolkit'
import { LRUCache } from 'lru-cache'
import { revisionTime, type ImageLane, type ImageUpstream } from '../src/lib/image-proxy-paths.ts'

const UPSTREAM_TIMEOUT_MS = 8000
// The web container runs in 192 MiB; this cache is the bulk of what the proxy keeps.
const MEMORY_CACHE_BYTES = 16 * 1024 * 1024
const HOUR_MS = 60 * 60 * 1000
const WIKI_TTL_MS = HOUR_MS
// A transcoded splash costs far more to make again than a thumbnail costs to fetch.
const SPLASH_TTL_MS = 24 * HOUR_MS
const SPLASH_WIDTH = 1280
// The splash is shown at 40 % opacity under a gradient, where quality 50 looks the same as 70.
const SPLASH_QUALITY = 50
const MAX_INPUT_PIXELS = 25_000_000
// Raster only: an SVG or HTML body served from prosbase.com could run script on the site's origin.
const SERVED_TYPES = new Set(['image/webp', 'image/png', 'image/jpeg', 'image/gif', 'image/avif'])
const USER_AGENT = 'Prosbase image proxy (+https://prosbase.com)'

// One container serves the whole site: a cold edge or a burst of distinct images must queue here
// rather than open unbounded upstream connections and sharp jobs at once. The largest paints
// (hero photos, splashes) have a narrow lane of their own, since they are the large fetches and
// the sharp jobs, so a page of thumbnails cannot hold them up. A thumbnail lane full of the
// largest bodies it accepts holds 16 x 512 KiB.
const LANES: Record<ImageLane, { slots: number; maxQueued: number; maxBodyBytes: number }> = {
    hero: { slots: 2, maxQueued: 50, maxBodyBytes: 3 * 1024 * 1024 },
    thumbnail: { slots: 16, maxQueued: 256, maxBodyBytes: 512 * 1024 },
}

type Sharp = (typeof import('sharp'))['default']

export interface ImageLoaderOptions {
    fetchImage?: (request: Request) => Promise<Response>
    loadSharp?: () => Promise<Sharp>
    upstreamTimeoutMs?: number
}

export interface LoadedImage {
    body: Uint8Array<ArrayBuffer>
    type: string
    fetchedAt: number
}

/** The upstream has no such image (Fandom's 404, Data Dragon's 403). */
export class UpstreamMissing extends Error {}

/** The image's lane already has as many loads waiting as it accepts. */
export class LaneFull extends Error {
    constructor(
        readonly lane: ImageLane,
        readonly queued: number,
    ) {
        super(`image proxy ${lane} lane is full (${queued} queued)`)
    }
}

class Lane {
    private readonly slots: Semaphore
    private waiting = 0

    constructor(
        private readonly name: ImageLane,
        capacity: number,
        private readonly maxQueued: number,
    ) {
        this.slots = new Semaphore(capacity)
    }

    async run<T>(job: () => Promise<T>): Promise<T> {
        await this.takeSlot()
        try {
            return await job()
        } finally {
            this.slots.release()
        }
    }

    // Only a load that has to wait counts against the queue; one that finds a free slot takes it
    // at once (the semaphore hands it over synchronously).
    private async takeSlot(): Promise<void> {
        if (this.slots.available > 0) return this.slots.acquire()
        if (this.waiting >= this.maxQueued) throw new LaneFull(this.name, this.waiting)
        this.waiting += 1
        try {
            await this.slots.acquire()
        } finally {
            this.waiting -= 1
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
async function readCapped(response: Response, maxBytes: number): Promise<Uint8Array<ArrayBuffer>> {
    if (Number(response.headers.get('Content-Length')) > maxBytes) throw new Error(`upstream body announced over ${maxBytes} bytes`)
    const chunks: Uint8Array[] = []
    let size = 0
    for await (const chunk of response.body ?? []) {
        size += chunk.byteLength
        if (size > maxBytes) throw new Error(`upstream body over ${maxBytes} bytes`)
        chunks.push(chunk)
    }
    if (size === 0) throw new Error('upstream body is empty')
    return Buffer.concat(chunks)
}

// Data Dragon answers a file it does not have with 403 and an XML error rather than 404. On
// Fandom a 403 or 429 means the proxy itself is being refused, which is a failure to report.
function isMissing(upstream: ImageUpstream, status: number): boolean {
    return status === 404 || (upstream.source === 'splash' && status === 403)
}

// A cb names when the wiki got the upload. One newer than the cached copy, and not from the
// future, means the copy predates it: fetch once more. Each real upload costs one refetch, and a
// made-up cb can at most refetch an image once a second.
function isNewerUpload(upstream: ImageUpstream, cached: LoadedImage | undefined): boolean {
    if (upstream.source !== 'fandom' || upstream.revision === undefined || !cached) return false
    const uploadedAt = revisionTime(upstream.revision)
    return uploadedAt > cached.fetchedAt && uploadedAt <= Date.now()
}

/** Loads upstream images through bounded lanes into a byte-bounded memory cache. */
export function createImageLoader({
    fetchImage = fetch,
    loadSharp = importSharp,
    upstreamTimeoutMs = UPSTREAM_TIMEOUT_MS,
}: ImageLoaderOptions = {}) {
    const lanes: Record<ImageLane, Lane> = {
        hero: new Lane('hero', LANES.hero.slots, LANES.hero.maxQueued),
        thumbnail: new Lane('thumbnail', LANES.thumbnail.slots, LANES.thumbnail.maxQueued),
    }
    let sharpModule: Promise<Sharp> | undefined

    // A failed load is forgotten so the next splash tries again, rather than failing until a restart.
    function getSharp(): Promise<Sharp> {
        sharpModule ??= loadSharp().catch((error: unknown) => {
            sharpModule = undefined
            throw error
        })
        return sharpModule
    }

    async function transcodeSplash(input: Uint8Array<ArrayBuffer>): Promise<Uint8Array<ArrayBuffer>> {
        const sharp = await getSharp()
        const output = await sharp(input, { limitInputPixels: MAX_INPUT_PIXELS })
            .resize({ width: SPLASH_WIDTH, withoutEnlargement: true })
            .webp({ quality: SPLASH_QUALITY })
            .toBuffer()
        // A view of sharp's own buffer, so the bytes are not copied once more.
        if (!(output.buffer instanceof ArrayBuffer)) throw new Error('sharp returned a shared buffer')
        return new Uint8Array(output.buffer, output.byteOffset, output.byteLength)
    }

    async function fetchUpstream(upstream: ImageUpstream, signal: AbortSignal): Promise<LoadedImage> {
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
        const body = await readCapped(response, LANES[upstream.lane].maxBodyBytes)
        const fetchedAt = Date.now()
        if (upstream.source === 'splash') return { body: await transcodeSplash(body), type: 'image/webp', fetchedAt }
        return { body, type, fetchedAt }
    }

    // One deadline from before the wait for a slot, over the fetch and the transcode. Two timers
    // carry it because the semaphore wait cannot be aborted: withTimeout answers the caller in
    // time, the signal aborts the fetch itself. A transcode under way finishes and frees its slot.
    function load(upstream: ImageUpstream, cacheSignal: AbortSignal): Promise<LoadedImage> {
        const signal = AbortSignal.any([cacheSignal, AbortSignal.timeout(upstreamTimeoutMs)])
        return withTimeout(() => lanes[upstream.lane].run(() => fetchUpstream(upstream, signal)), upstreamTimeoutMs)
    }

    // Keyed without cb, so every path that decodes to one image shares one entry and concurrent
    // misses for it share one fetch. A failed load is not stored; a failed refetch of an expired
    // or superseded entry serves the copy it had.
    const images = new LRUCache<string, LoadedImage, { upstream: ImageUpstream }>({
        maxSize: MEMORY_CACHE_BYTES,
        sizeCalculation: (image) => image.body.byteLength,
        ttl: WIKI_TTL_MS,
        allowStaleOnFetchRejection: true,
        fetchMethod: (_key, _stale, { signal, context }) => load(context.upstream, signal),
    })

    return {
        async load(upstream: ImageUpstream): Promise<LoadedImage> {
            const forceRefresh = isNewerUpload(upstream, images.peek(upstream.cacheKey, { allowStale: true }))
            const ttl = upstream.source === 'splash' ? SPLASH_TTL_MS : WIKI_TTL_MS
            // With allowStaleOnFetchRejection a rejected load with no copy to fall back on resolves
            // to undefined; the status keeps the error, which decides the response.
            const status: LRUCache.Status<string, LoadedImage, { upstream: ImageUpstream }> = {}
            const image = await images.fetch(upstream.cacheKey, { context: { upstream }, ttl, forceRefresh, status })
            if (!image) throw status.fetchError ?? new Error('image cache returned nothing')
            return image
        },
    }
}
