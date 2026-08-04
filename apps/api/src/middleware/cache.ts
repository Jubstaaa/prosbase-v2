import type { Context, Next } from 'hono'
import { redis } from '../redis.ts'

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

    return async (c: Context, next: Next) => {
        const key = keyFn ? keyFn(c) : `cache:${c.req.url}`

        const cached = await redis.get(key)
        if (cached) {
            c.header('Cache-Control', cacheControl)
            c.header('Vary', 'Accept-Encoding')
            return c.json(JSON.parse(cached))
        }

        await next()

        if (c.res.status === 200) {
            const body = await c.res.clone().text()
            if (!shouldCache || shouldCache(body)) {
                await redis.set(key, body, 'EX', ttlSeconds)
            }
            c.header('Cache-Control', cacheControl)
            // Drop `Vary: Origin` (set by CORS) so Cloudflare will edge-cache these
            // public, origin-independent responses.
            c.header('Vary', 'Accept-Encoding')
        }
    }
}

export async function invalidatePattern(pattern: string) {
    const keys = await redis.keys(pattern)
    if (keys.length > 0) {
        await redis.del(...keys)
    }
}
