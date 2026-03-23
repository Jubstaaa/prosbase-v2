import type { Context, Next } from 'hono'
import { redis } from '../redis.ts'

export function cache(ttlSeconds: number, keyFn?: (c: Context) => string) {
    return async (c: Context, next: Next) => {
        const key = keyFn ? keyFn(c) : `cache:${c.req.url}`

        const cached = await redis.get(key)
        if (cached) {
            return c.json(JSON.parse(cached))
        }

        await next()

        if (c.res.status === 200) {
            const body = await c.res.clone().text()
            await redis.set(key, body, 'EX', ttlSeconds)
        }
    }
}

export async function invalidatePattern(pattern: string) {
    const keys = await redis.keys(pattern)
    if (keys.length > 0) {
        await redis.del(...keys)
    }
}
