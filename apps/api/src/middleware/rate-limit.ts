import type { Context } from 'hono'
import { MemoryStore, rateLimiter } from 'hono-rate-limiter'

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

// One bucket for every caller, counting only requests that failed. The per-address limit
// trusts a header, so anyone who reaches the origin directly can give each attempt a new
// address; no header splits this one. The price is that enough failures lock the route for
// everybody until the window passes.
export function sharedFailureLimit(limit: number, windowMs: number, message: string) {
    const store = new MemoryStore()
    const limiter = rateLimiter({
        windowMs,
        limit,
        standardHeaders: 'draft-6',
        keyGenerator: () => 'everyone',
        skipSuccessfulRequests: true,
        store,
        message: { error: message },
    })
    return Object.assign(limiter, { reset: () => store.resetAll() })
}
