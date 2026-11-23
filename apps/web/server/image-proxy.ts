import { Semaphore } from 'es-toolkit'
import type { Context, Handler } from 'hono'
import { LRUCache } from 'lru-cache'
import { imageUpstream, type ImageUpstream } from '../src/lib/image-proxy-paths.ts'

const UPSTREAM_TIMEOUT_MS = 8000
const MAX_UPSTREAM_BYTES = 3 * 1024 * 1024
const MEMORY_CACHE_BYTES = 48 * 1024 * 1024
const MEMORY_CACHE_TTL_MS = 60 * 60 * 1000
// One container serves the whole site: a cold edge or a burst of distinct images must queue
// here rather than open unbounded upstream connections and sharp jobs at once.
const UPSTREAM_CONCURRENCY = 6
const SPLASH_WIDTH = 1280
const SPLASH_QUALITY = 70
const MAX_INPUT_PIXELS = 25_000_000
// Raster only: an SVG or HTML body served from prosbase.com could run script on the site's origin.
const SERVED_TYPES = new Set(['image/webp', 'image/png', 'image/jpeg', 'image/gif', 'image/avif'])
const USER_AGENT = 'Prosbase image proxy (+https://prosbase.com)'

const CACHE_PINNED = 'public, max-age=31536000, immutable'
const CACHE_UNPINNED = 'public, max-age=604800, stale-while-revalidate=86400'
// Cheap for Cloudflare to absorb probing of paths the proxy will never serve.
const CACHE_UNSERVED_PATH = 'public, max-age=3600'
const CACHE_UPSTREAM_MISSING = 'public, max-age=300'

export interface ImageProxyOptions {
    fetchImage?: (request: Request) => Promise<Response>
}

interface ProxiedImage {
    body: Uint8Array<ArrayBuffer>
    type: string
}

class UpstreamMissing extends Error {}

type Sharp = (typeof import('sharp'))['default']

// Loaded on the first splash rather than at startup: a broken native module then costs splash
// images their 502, not the whole site its boot.
let sharpModule: Promise<Sharp> | undefined
function loadSharp(): Promise<Sharp> {
    sharpModule ??= import('sharp').then((module) => module.default)
    return sharpModule
}

async function transcodeSplash(input: Uint8Array<ArrayBuffer>): Promise<ProxiedImage> {
    const sharp = await loadSharp()
    const body = await sharp(input, { limitInputPixels: MAX_INPUT_PIXELS })
        .resize({ width: SPLASH_WIDTH, withoutEnlargement: true })
        .webp({ quality: SPLASH_QUALITY })
        .toBuffer()
    return { body: new Uint8Array(body), type: 'image/webp' }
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

export function createImageProxy({ fetchImage = fetch }: ImageProxyOptions = {}): Handler {
    const upstreamSlots = new Semaphore(UPSTREAM_CONCURRENCY)

    async function load(upstream: ImageUpstream, signal: AbortSignal): Promise<ProxiedImage> {
        await upstreamSlots.acquire()
        try {
            const response = await fetchImage(
                new Request(upstream.url, {
                    headers: { Accept: 'image/webp', 'User-Agent': USER_AGENT },
                    redirect: 'error',
                    signal: AbortSignal.any([signal, AbortSignal.timeout(UPSTREAM_TIMEOUT_MS)]),
                }),
            )
            if (response.status === 404) throw new UpstreamMissing()
            if (!response.ok) throw new Error(`upstream status ${response.status}`)

            const type = servedType(response)
            const body = await readCapped(response)
            return upstream.source === 'splash' ? await transcodeSplash(body) : { body, type }
        } finally {
            upstreamSlots.release()
        }
    }

    // Keyed by the upstream URL, so every path that decodes to one image shares one entry, and
    // concurrent misses for it share one fetch. A failed load is not stored.
    const images = new LRUCache<string, ProxiedImage, { upstream: ImageUpstream }>({
        maxSize: MEMORY_CACHE_BYTES,
        sizeCalculation: (image) => image.body.byteLength,
        ttl: MEMORY_CACHE_TTL_MS,
        fetchMethod: (_url, _stale, { signal, context }) => load(context.upstream, signal),
    })

    function answer(c: Context, status: 200 | 404 | 502, cacheControl: string, image?: ProxiedImage): Response {
        c.header('Cache-Control', cacheControl)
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
            const image = await images.fetch(upstream.url, { context: { upstream } })
            if (!image) throw new Error('image cache returned nothing')
            return answer(c, 200, upstream.pinned ? CACHE_PINNED : CACHE_UNPINNED, image)
        } catch (error) {
            if (error instanceof UpstreamMissing) return answer(c, 404, CACHE_UPSTREAM_MISSING)
            console.error(`[web] image proxy failed for ${url.pathname}:`, error)
            return answer(c, 502, 'no-store')
        }
    }
}
