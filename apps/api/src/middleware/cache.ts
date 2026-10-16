import type { Context, Next } from 'hono'
import { cacheRedis } from '../redis.ts'

// Concurrent misses for the same key wait on the first request instead of each running
// the query — without this an expiring hot key sends every in-flight request to the DB.
const inFlight = new Map<string, Promise<string | null>>()

async function readCache(key: string): Promise<string | null> {
    try {
        return await cacheRedis.get(key)
    } catch {
        return null
    }
}

async function writeCache(key: string, body: string, ttlSeconds: number) {
    try {
        await cacheRedis.set(key, body, 'EX', ttlSeconds)
    } catch {
        // A cache outage must degrade to uncached responses, not 500s.
    }
}

// Keys on the exact query (sorted) rather than defaults like `q.region || 'all'`: those made
// `?region=all` share a key with the unfiltered request and serve its empty result to everyone.
export function queryKey(prefix: string) {
    return (c: Context) => {
        const params = new URL(c.req.url).searchParams
        params.sort()
        return `${prefix}:${params.toString()}`
    }
}

// ttlSeconds: origin redis TTL. edgeTtlSeconds: CDN/browser Cache-Control TTL
// (defaults to ttlSeconds). Decoupled so immutable responses (match detail) can
// be edge-cached for days while redis stays lean.
export function cache(
    ttlSeconds: number,
    keyFn?: (c: Context) => string,
    edgeTtlSeconds?: number,
    // Returning false stores nothing. Needed where an empty body means "we ran out of time",
    // not "there is nothing" — caching that would serve the failure for the whole TTL.
    shouldCache?: (body: string) => boolean,
) {
    const edgeTtl = edgeTtlSeconds ?? ttlSeconds
    const cacheControl = `public, max-age=${edgeTtl}, s-maxage=${edgeTtl}, stale-while-revalidate=60`

    const respond = (c: Context, body: string) => {
        c.header('Cache-Control', cacheControl)
        c.header('Vary', 'Accept-Encoding')
        return c.body(body, 200, { 'Content-Type': 'application/json' })
    }

    return async (c: Context, next: Next) => {
        const key = keyFn ? keyFn(c) : `cache:${c.req.url}`

        const cached = await readCache(key)
        if (cached) return respond(c, cached)

        const pending = inFlight.get(key)
        if (pending) {
            const shared = await pending
            if (shared) return respond(c, shared)
            return next()
        }

        let settle!: (body: string | null) => void
        inFlight.set(key, new Promise((resolve) => { settle = resolve }))

        let body: string | null = null
        try {
            await next()
            if (c.res.status === 200) {
                body = await c.res.clone().text()
                if (!shouldCache || shouldCache(body)) await writeCache(key, body, ttlSeconds)
                c.header('Cache-Control', cacheControl)
                // Drop `Vary: Origin` (set by CORS) so Cloudflare will edge-cache these
                // public, origin-independent responses.
                c.header('Vary', 'Accept-Encoding')
            }
        } finally {
            inFlight.delete(key)
            settle(body)
        }
    }
}

export async function invalidatePattern(pattern: string) {
    const stream = cacheRedis.scanStream({ match: pattern, count: 500 })
    for await (const keys of stream) {
        if (keys.length > 0) await cacheRedis.unlink(...keys)
    }
}
