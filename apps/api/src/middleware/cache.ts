import type { Context, Next } from 'hono'
import type Redis from 'ioredis'

import { SHARED_REDIS_KEYS } from '@prosbase/shared/redis-keys'

import { createLogger } from '../logger.ts'
import { cacheRedis } from '../redis.ts'

const log = createLogger('cache')

export interface CacheStore {
    get(key: string): Promise<null | string>
    set(
        key: string,
        value: string,
        mode: 'EX',
        ttlSeconds: number
    ): Promise<unknown>
}

interface CacheOptions {
    edgeTtl?: number
    key: (c: Context) => string

    shouldCache?: (body: string, c: Context) => boolean

    ttl: number
}

export function createCache(store: CacheStore) {
    const inFlight = new Map<string, Promise<null | string>>()

    let storeFailing = false

    function storeFailed(operation: string, key: string, error: unknown) {
        if (storeFailing) return
        storeFailing = true
        log.error(
            { err: error, key, operation },
            `${operation} failed for ${key}, serving uncached until the store recovers`
        )
    }

    function storeWorked() {
        if (!storeFailing) return
        storeFailing = false
        log.info('Store reachable again')
    }

    async function readCache(key: string): Promise<null | string> {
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

    return function cache({
        edgeTtl: edgeTtlSeconds,
        key: keyFn,
        shouldCache,
        ttl: ttlSeconds,
    }: CacheOptions) {
        const edgeTtl = edgeTtlSeconds ?? ttlSeconds
        const isPublic = edgeTtl > 0
        const cacheControl = isPublic
            ? `public, max-age=${edgeTtl}, s-maxage=${edgeTtl}, stale-while-revalidate=60`
            : 'private, no-store'

        const setCacheHeaders = (c: Context) => {
            c.header('Cache-Control', cacheControl)

            if (isPublic) c.header('Vary', 'Accept-Encoding')
        }

        const respond = (c: Context, body: string) => {
            setCacheHeaders(c)
            return c.body(body, 200, { 'Content-Type': 'application/json' })
        }

        const fill = async (
            c: Context,
            next: Next,
            key: string
        ): Promise<null | string> => {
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

        return async (
            c: Context,
            next: Next
        ): Promise<Response | undefined> => {
            const key = keyFn(c)

            const cached = await readCache(key)
            if (cached) return respond(c, cached)

            const pending = inFlight.get(key)
            if (pending) {
                const shared = await pending
                if (shared) return respond(c, shared)
                await fill(c, next, key)
                return undefined
            }

            let settle!: (body: null | string) => void
            inFlight.set(
                key,
                new Promise(resolve => {
                    settle = resolve
                })
            )

            let cacheable: null | string = null
            try {
                cacheable = await fill(c, next, key)
            } finally {
                inFlight.delete(key)
                settle(cacheable)
            }
            return undefined
        }
    }
}

export function queryKey(
    prefix: string,
    allowedParams: readonly string[] = []
) {
    return (c: Context) => {
        const query = new URL(c.req.url).searchParams

        const params = new URLSearchParams(
            allowedParams.flatMap(name => {
                const value = query.get(name)
                return value === null ? [] : [[name, value]]
            })
        )
        params.sort()
        return `${prefix}:${c.req.path}:${params.toString()}`
    }
}

export const cache = createCache(cacheRedis)

async function unlinkPattern(client: Redis, pattern: string) {
    const stream = client.scanStream({ count: 500, match: pattern })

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

const INVALIDATED_PATTERNS = [...PLAYER_CACHE_PATTERNS, 'lbsnap:*:cur']

export async function invalidatePlayerCaches() {
    const results = await Promise.allSettled(
        INVALIDATED_PATTERNS.map(pattern => unlinkPattern(cacheRedis, pattern))
    )

    for (const result of results) {
        if (result.status === 'rejected')
            log.error({ err: result.reason }, 'Invalidation failed')
    }
}
