import type { Context } from 'hono'
import { rateLimiter } from 'hono-rate-limiter'

// Only Cloudflare's header is trusted: x-forwarded-for is whatever the client sent, so
// requests that bypass the edge all share one bucket instead of picking their own.
function clientKey(c: Context) {
    return c.req.header('cf-connecting-ip') ?? 'shared'
}

export function ipRateLimit(limit: number, windowMs: number, message = 'Too many requests. Please try again later.') {
    return rateLimiter({
        windowMs,
        limit,
        standardHeaders: 'draft-6',
        keyGenerator: clientKey,
        message: { error: message },
    })
}
