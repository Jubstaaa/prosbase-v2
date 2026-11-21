import type { Context, Next } from 'hono'
import type Redis from 'ioredis'
import { SHARED_REDIS_KEYS } from '@prosbase/shared'
import { createLogger } from '../logger.ts'
import { cacheRedis } from '../redis.ts'

const log = createLogger('cache')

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
        // First value only, the same one the handlers validate: repeating a param must not mint keys.
        const params = new URLSearchParams(
            allowedParams.flatMap((name) => {
                const value = query.get(name)
                return value === null ? [] : [[name, value]]
            }),
        )
        params.sort()
        return `${prefix}:${c.req.path}:${params.toString()}`
    }
}

interface CacheOptions {
    // Origin (Redis) TTL in seconds.
    ttl: number
    key: (c: Context) => string
    // CDN/browser Cache-Control TTL, defaulting to `ttl`. Decoupled so immutable responses
    // (match detail) can be edge-cached for days while Redis stays lean. 0 is for routes
    // behind auth: Cloudflare caches a `public` response even when the request carried
    // credentials.
    edgeTtl?: number
    // Returning false stores nothing, here or at the edge. Needed where a 200 body means
    // "we ran out of time", not "there is nothing": caching that would serve the failure
    // for the whole TTL.
    shouldCache?: (body: string, c: Context) => boolean
}

export function createCache(store: CacheStore) {
    // Concurrent misses for the same key wait on the first request instead of each running
    // the query — without this an expiring hot key sends every in-flight request to the DB.
    const inFlight = new Map<string, Promise<string | null>>()

    // A cache outage must degrade to uncached responses, not 500s. Every request would hit
    // the same failure, so it is logged once when the outage starts and once when it ends.
    let storeFailing = false

    function storeFailed(operation: string, key: string, error: unknown) {
        if (storeFailing) return
        storeFailing = true
        log.error({ err: error, operation, key }, `${operation} failed for ${key}, serving uncached until the store recovers`)
    }

    function storeWorked() {
        if (!storeFailing) return
        storeFailing = false
        log.info('Store reachable again')
    }

    async function readCache(key: string): Promise<string | null> {
        try {
            const value = await store.get(key)
            storeWorked()
            return value
        } catch (error) {
            storeFailed('Read', key, error)
            return null
        }
    }

    async function writeCache(key: string, body: string, ttlSeconds: number) {
        try {
            await store.set(key, body, 'EX', ttlSeconds)
            storeWorked()
        } catch (error) {
            storeFailed('Write', key, error)
        }
    }

    return function cache({ ttl: ttlSeconds, key: keyFn, edgeTtl: edgeTtlSeconds, shouldCache }: CacheOptions) {
        const edgeTtl = edgeTtlSeconds ?? ttlSeconds
        const isPublic = edgeTtl > 0
        const cacheControl = isPublic ? `public, max-age=${edgeTtl}, s-maxage=${edgeTtl}, stale-while-revalidate=60` : 'private, no-store'

        const setCacheHeaders = (c: Context) => {
            c.header('Cache-Control', cacheControl)
            // Drop `Vary: Origin` (set by CORS) so Cloudflare will edge-cache these
            // public, origin-independent responses.
            if (isPublic) c.header('Vary', 'Accept-Encoding')
        }

        const respond = (c: Context, body: string) => {
            setCacheHeaders(c)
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
            setCacheHeaders(c)
            return body
        }

        // Typed as a plain Response: a hit replays the handler's own JSON, and the typed
        // client (hono/client) would otherwise read the c.body() replay as a text response.
        return async (c: Context, next: Next): Promise<Response | undefined> => {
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
            inFlight.set(
                key,
                new Promise((resolve) => {
                    settle = resolve
                }),
            )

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
    // ioredis types the scan stream's chunks as any; each one is a batch of matched keys.
    for await (const keys of stream as AsyncIterable<string[]>) {
        if (keys.length > 0) await client.unlink(...keys)
    }
}

const PLAYER_CACHE_PATTERNS = [
    'players:*',
    SHARED_REDIS_KEYS.leaderboardCachePattern,
    'search:*',
    'meta:*',
    'live:*',
    'pentakills:*',
    'ghosts:*',
    'game-data:*',
]

// Dropping only the leaderboard's `cur` pointer makes the next request rank afresh while
// scroll sessions pinned to an older snapshot finish undisturbed.
const INVALIDATED_PATTERNS = [...PLAYER_CACHE_PATTERNS, 'lbsnap:*:cur']

// Callers run this after their write has committed, so it must not reject: a cache outage
// would turn a saved change into a 500 and invite a duplicate retry. Stale entries expire
// on their own TTL.
export async function invalidatePlayerCaches() {
    const results = await Promise.allSettled(INVALIDATED_PATTERNS.map((pattern) => unlinkPattern(cacheRedis, pattern)))

    for (const result of results) {
        if (result.status === 'rejected') log.error({ err: result.reason }, 'Invalidation failed')
    }
}
