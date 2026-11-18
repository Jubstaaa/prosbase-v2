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

// One bucket for every caller, counting only rejected credentials (401). The per-address limit
// trusts a header, so anyone who reaches the origin directly can give each attempt a new
// address; no header splits this one. The price is that enough wrong guesses lock the route
// for everybody until the window passes, so malformed requests, which say nothing about the
// password, must not count.
export function sharedFailureLimit(limit: number, windowMs: number, message: string) {
    const store = new MemoryStore()
    const limiter = rateLimiter({
        windowMs,
        limit,
        standardHeaders: 'draft-6',
        keyGenerator: () => 'everyone',
        skipSuccessfulRequests: true,
        requestWasSuccessful: (c) => c.res.status !== 401,
        store,
        message: { error: message },
    })
    return Object.assign(limiter, { reset: () => store.resetAll() })
}
