import type { Context } from 'hono'
import type Redis from 'ioredis'
import { RedisStore, rateLimiter, type ClientRateLimitInfo, type RedisClient, type Store } from 'hono-rate-limiter'
import { rateLimitRedis } from '../redis.ts'

// Only Cloudflare's header is trusted: x-forwarded-for is whatever the client sent, so
// requests that bypass the edge all share one bucket instead of picking their own.
function clientKey(c: Context) {
    return c.req.header('cf-connecting-ip') ?? 'shared'
}

const SHARED_KEY = 'everyone'

// Each limiter is named so that two routes counting the same address keep separate tallies,
// as they did when every limiter had its own in-memory store.
export type StoreFactory = (name: string) => Store

export function createRateLimits(storeFor: StoreFactory) {
    // Losing the store must not take the site down with it, so limiters fail open: an outage
    // briefly lifts the limits rather than turning every request into a 500. Every request
    // would hit the same failure, so it is logged once when the outage starts and once when
    // it ends.
    let storeFailing = false

    function storeFailed(operation: string, name: string, error: unknown) {
        if (storeFailing) return
        storeFailing = true
        console.error(`[RateLimit] ${operation} failed for ${name}, not limiting until the store recovers:`, error)
    }

    function storeWorked() {
        if (!storeFailing) return
        storeFailing = false
        console.info('[RateLimit] Store reachable again')
    }

    function failOpen(name: string, store: Store): Store {
        return {
            init: (options) => store.init?.(options),
            prefix: store.prefix,
            async increment(key): Promise<ClientRateLimitInfo> {
                try {
                    const info = await store.increment(key)
                    storeWorked()
                    return info
                } catch (error) {
                    storeFailed('Increment', name, error)
                    return { totalHits: 0 }
                }
            },
            async decrement(key) {
                try {
                    await store.decrement(key)
                } catch (error) {
                    storeFailed('Decrement', name, error)
                }
            },
            resetKey: (key) => store.resetKey(key),
        }
    }

    function ipRateLimit(name: string, limit: number, windowMs: number, message = 'Too many requests. Please try again later.') {
        return rateLimiter({
            windowMs,
            limit,
            standardHeaders: 'draft-6',
            keyGenerator: clientKey,
            store: failOpen(name, storeFor(name)),
            message: { error: message },
        })
    }

    // One bucket for every caller, counting only rejected credentials (401). The per-address limit
    // trusts a header, so anyone who reaches the origin directly can give each attempt a new
    // address; no header splits this one. The price is that enough wrong guesses lock the route
    // for everybody until the window passes, so malformed requests, which say nothing about the
    // password, must not count.
    function sharedFailureLimit(name: string, limit: number, windowMs: number, message: string) {
        const store = failOpen(name, storeFor(name))
        const limiter = rateLimiter({
            windowMs,
            limit,
            standardHeaders: 'draft-6',
            keyGenerator: () => SHARED_KEY,
            skipSuccessfulRequests: true,
            requestWasSuccessful: (c) => c.res.status !== 401,
            store,
            message: { error: message },
        })
        return Object.assign(limiter, { reset: () => store.resetKey(SHARED_KEY) })
    }

    return { ipRateLimit, sharedFailureLimit }
}

// RedisStore speaks node-redis' calling convention; ioredis takes the key count and spreads
// keys and arguments instead.
export function ioredisClient(client: Redis): RedisClient {
    return {
        scriptLoad: (script) => client.script('LOAD', script) as Promise<string>,
        evalsha: (sha1, keys, args) => client.evalsha(sha1, keys.length, ...keys, ...(args as (string | number)[])) as never,
        decr: (key) => client.decr(key),
        del: (key) => client.del(key),
    }
}

// The counters live in the main Redis rather than in each process, so a limit holds across
// deploys and across every API instance behind the tunnel.
export const { ipRateLimit, sharedFailureLimit } = createRateLimits(
    (name) => new RedisStore({ client: ioredisClient(rateLimitRedis), prefix: `ratelimit:${name}:` }),
)
