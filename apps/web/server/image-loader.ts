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
interface LaneConfig {
    slots: number
    maxQueued: number
    maxBodyBytes: number
}
const LANES = {
    hero: { slots: 2, maxQueued: 50, maxBodyBytes: 3 * 1024 * 1024 },
    thumbnail: { slots: 16, maxQueued: 256, maxBodyBytes: 512 * 1024 },
} satisfies Record<ImageLane, LaneConfig>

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

export type ImageLoad =
    | { image: LoadedImage; stale: false }
    // The copy was kept because loading it again failed (cause), so it may be out of date.
    | { image: LoadedImage; stale: true; cause: unknown }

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
    private readonly maxQueued: number
    private waiting = 0

    constructor(private readonly name: ImageLane) {
        this.slots = new Semaphore(LANES[name].slots)
        this.maxQueued = LANES[name].maxQueued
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

function contentType(response: Response): string {
    return (response.headers.get('Content-Type') ?? '').split(';')[0]?.trim().toLowerCase() ?? ''
}

// A body that is not read is cancelled, so its connection is released now rather than whenever
// the garbage collector gets to it. That release is best effort: cancelling a stream that has
// already errored rejects, and the refusal, not that rejection, decides the response.
async function refuse(response: Response, error: Error): Promise<never> {
    await response.body?.cancel().catch(() => undefined)
    throw error
}

// fetch has no response size limit and Content-Length may be missing, so the body is counted
// as it streams in and the read stops as soon as it passes the cap (leaving for-await cancels it).
async function readCapped(response: Response, maxBytes: number): Promise<Uint8Array<ArrayBuffer>> {
    if (Number(response.headers.get('Content-Length')) > maxBytes) {
        return refuse(response, new Error(`upstream body announced over ${maxBytes} bytes`))
    }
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
// future, means the copy predates it: fetch once more. Each real upload costs one refetch. A
// made-up cb can refetch an image at most once a second while those fetches succeed; a failed one
// leaves the copy's time as it was, so then only the lanes bound it.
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
    const lanes: Record<ImageLane, Lane> = { hero: new Lane('hero'), thumbnail: new Lane('thumbnail') }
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
        if (isMissing(upstream, response.status)) return refuse(response, new UpstreamMissing(`upstream status ${response.status}`))
        if (!response.ok) return refuse(response, new Error(`upstream status ${response.status}`))
        const type = contentType(response)
        if (!SERVED_TYPES.has(type)) return refuse(response, new Error(`upstream content type "${type}" is not a served image type`))

        const body = await readCapped(response, LANES[upstream.lane].maxBodyBytes)
        const fetchedAt = Date.now()
        if (upstream.source === 'splash') return { body: await transcodeSplash(body), type: 'image/webp', fetchedAt }
        return { body, type, fetchedAt }
    }

    // One deadline from before the wait for a slot, over the fetch and the transcode. Two timers
    // carry it because the semaphore wait cannot be aborted: withTimeout answers the caller in
    // time, the signal aborts the fetch itself. A transcode under way finishes and frees its slot.
    // When lru-cache abandons the load (its entry was evicted or replaced), the cache signal
    // aborts the fetch and lifts withTimeout's timer with it.
    function load(upstream: ImageUpstream, cacheSignal: AbortSignal): Promise<LoadedImage> {
        const signal = AbortSignal.any([cacheSignal, AbortSignal.timeout(upstreamTimeoutMs)])
        return withTimeout(() => lanes[upstream.lane].run(() => fetchUpstream(upstream, signal)), upstreamTimeoutMs, {
            signal: cacheSignal,
        })
    }

    // Keyed without cb, so every path that decodes to one image shares one entry and concurrent
    // misses for it share one fetch, and its outcome: a rejection reaches every request that
    // joined it. A failed load is not stored. A failed refetch keeps the copy it would have
    // replaced (noDeleteOnFetchRejection), unless Fandom said the upload is gone: load() below
    // drops it then.
    const images = new LRUCache<string, LoadedImage, { upstream: ImageUpstream }>({
        maxSize: MEMORY_CACHE_BYTES,
        sizeCalculation: (image) => image.body.byteLength,
        ttl: WIKI_TTL_MS,
        noDeleteOnFetchRejection: true,
        fetchMethod: (_key, _stale, { signal, context }) => load(context.upstream, signal),
    })

    return {
        async load(upstream: ImageUpstream): Promise<ImageLoad> {
            const forceRefresh = isNewerUpload(upstream, images.peek(upstream.cacheKey, { allowStale: true }))
            const ttl = upstream.source === 'splash' ? SPLASH_TTL_MS : WIKI_TTL_MS
            try {
                return { image: await images.forceFetch(upstream.cacheKey, { context: { upstream }, ttl, forceRefresh }), stale: false }
            } catch (error) {
                // Fandom's own answer that an upload is gone wins over the copy: a deleted or
                // taken-down upload stops being served instead of lingering while it stays hot. A
                // splash is only asked for a champion the site lists, so Data Dragon's 403 for one
                // is more likely a refusal than a deletion, and its copy is kept like any failure's.
                if (error instanceof UpstreamMissing && upstream.source === 'fandom') {
                    images.delete(upstream.cacheKey)
                    throw error
                }
                // An upstream that is down, or a full lane, then costs a possibly outdated image,
                // not a broken one.
                const kept = images.peek(upstream.cacheKey, { allowStale: true })
                if (kept) return { image: kept, stale: true, cause: error }
                throw error
            }
        },
    }
}
