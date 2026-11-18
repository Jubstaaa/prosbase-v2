import type { Context, Next } from 'hono'
import type Redis from 'ioredis'
import { cacheRedis, redis } from '../redis.ts'

export interface CacheStore {
    get(key: string): Promise<string | null>
    set(key: string, value: string, mode: 'EX', ttlSeconds: number): Promise<unknown>
}

// Keys on the exact query (sorted) rather than defaults like `q.region || 'all'`: those made
// `?region=all` share a key with the unfiltered request and serve its empty result to everyone.
// Only the listed params take part, so `?x=1`, `?x=2`, ... cannot mint a new key per request.
export function queryKey(prefix: string, allowedParams: readonly string[] = []) {
    return (c: Context) => {
        const query = new URL(c.req.url).searchParams
        const params = new URLSearchParams(
            allowedParams.flatMap((name) => query.getAll(name).map((value) => [name, value])),
        )
        params.sort()
        return `${prefix}:${c.req.path}:${params.toString()}`
    }
}

export function createCache(store: CacheStore) {
    // Concurrent misses for the same key wait on the first request instead of each running
    // the query — without this an expiring hot key sends every in-flight request to the DB.
    const inFlight = new Map<string, Promise<string | null>>()

    async function readCache(key: string): Promise<string | null> {
        try {
            return await store.get(key)
        } catch {
            return null
        }
    }

    async function writeCache(key: string, body: string, ttlSeconds: number) {
        try {
            await store.set(key, body, 'EX', ttlSeconds)
        } catch {
            // A cache outage must degrade to uncached responses, not 500s.
        }
    }

    // ttlSeconds: origin redis TTL. edgeTtlSeconds: CDN/browser Cache-Control TTL
    // (defaults to ttlSeconds). Decoupled so immutable responses (match detail) can
    // be edge-cached for days while redis stays lean.
    return function cache(
        ttlSeconds: number,
        keyFn: (c: Context) => string,
        edgeTtlSeconds?: number,
        // Returning false stores nothing, here or at the edge. Needed where a 200 body means
        // "we ran out of time", not "there is nothing" — caching that would serve the failure
        // for the whole TTL.
        shouldCache?: (body: string, c: Context) => boolean,
    ) {
        const edgeTtl = edgeTtlSeconds ?? ttlSeconds
        const cacheControl = `public, max-age=${edgeTtl}, s-maxage=${edgeTtl}, stale-while-revalidate=60`

        const respond = (c: Context, body: string) => {
            c.header('Cache-Control', cacheControl)
            c.header('Vary', 'Accept-Encoding')
            return c.body(body, 200, { 'Content-Type': 'application/json' })
        }

        const fill = async (c: Context, next: Next, key: string): Promise<string | null> => {
            await next()
            if (c.res.status !== 200) return null

            const body = await c.res.clone().text()
            if (shouldCache && !shouldCache(body, c)) {
                c.header('Cache-Control', 'no-store')
                return null
            }

            await writeCache(key, body, ttlSeconds)
            c.header('Cache-Control', cacheControl)
            // Drop `Vary: Origin` (set by CORS) so Cloudflare will edge-cache these
            // public, origin-independent responses.
            c.header('Vary', 'Accept-Encoding')
            return body
        }

        return async (c: Context, next: Next) => {
            const key = keyFn(c)

            const cached = await readCache(key)
            if (cached) return respond(c, cached)

            const pending = inFlight.get(key)
            if (pending) {
                const shared = await pending
                if (shared) return respond(c, shared)
                await fill(c, next, key)
                return
            }

            let settle!: (body: string | null) => void
            inFlight.set(key, new Promise((resolve) => { settle = resolve }))

            let cacheable: string | null = null
            try {
                cacheable = await fill(c, next, key)
            } finally {
                inFlight.delete(key)
                settle(cacheable)
            }
        }
    }
}

export const cache = createCache(cacheRedis)

async function unlinkPattern(client: Redis, pattern: string) {
    const stream = client.scanStream({ match: pattern, count: 500 })
    for await (const keys of stream) {
        if (keys.length > 0) await client.unlink(...keys)
    }
}

const PLAYER_CACHE_PATTERNS = [
    'players:*',
    'leaderboard:*',
    'search:*',
    'meta:*',
    'live:*',
    'pentakills:*',
    'ghosts:*',
    'game-data:*',
]

// Leaderboard snapshots live on the main Redis; dropping the `cur` pointer makes the next
// request rank afresh while scroll sessions pinned to an older version finish undisturbed.
export async function invalidatePlayerCaches() {
    await Promise.all([
        ...PLAYER_CACHE_PATTERNS.map((pattern) => unlinkPattern(cacheRedis, pattern)),
        unlinkPattern(redis, 'lbsnap:*:cur'),
    ])
}
