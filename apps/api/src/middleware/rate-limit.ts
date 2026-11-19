import type { Context } from 'hono'
import type Redis from 'ioredis'
import { RedisStore, rateLimiter, type ClientRateLimitInfo, type RedisClient, type Store } from 'hono-rate-limiter'
import { createLogger } from '../logger.ts'
import { rateLimitRedis } from '../redis.ts'

const log = createLogger('rate-limit')

// Only Cloudflare's header is trusted: x-forwarded-for is whatever the client sent, so
// requests that bypass the edge all share one bucket instead of picking their own.
function clientKey(c: Context) {
    return c.req.header('cf-connecting-ip') ?? 'shared'
}

const SHARED_KEY = 'everyone'

// Counting a request this far over any limit makes the limiter answer with its usual 429.
const REFUSE = Number.MAX_SAFE_INTEGER

// Each limiter is named so that two routes counting the same address keep separate tallies,
// as they did when every limiter had its own in-memory store.
export type StoreFactory = (name: string) => Store

interface LimitOptions {
    message?: string
    // Public routes fail open: an outage briefly lifts their limits rather than turning every
    // request into an error. A limiter that is the only thing standing between a password
    // and unlimited guessing fails closed instead and refuses requests until the store is back.
    failClosed?: boolean
}

export function createRateLimits(storeFor: StoreFactory) {
    // Every request would hit the same failure, so it is logged once when the outage starts
    // and once when it ends.
    let storeFailing = false

    function storeFailed(operation: string, name: string, error: unknown) {
        if (storeFailing) return
        storeFailing = true
        log.error(
            { err: error, operation, limiter: name },
            `${operation} failed for ${name}; until the store recovers, fail-open limits are lifted and fail-closed ones refuse every request`,
        )
    }

    function storeWorked() {
        if (!storeFailing) return
        storeFailing = false
        log.info('Store reachable again')
    }

    function guarded(name: string, store: Store, { failClosed = false }: LimitOptions): Store {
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
                    return { totalHits: failClosed ? REFUSE : 0 }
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

    function ipRateLimit(name: string, limit: number, windowMs: number, options: LimitOptions = {}) {
        return rateLimiter({
            windowMs,
            limit,
            standardHeaders: 'draft-6',
            keyGenerator: clientKey,
            store: guarded(name, storeFor(name), options),
            message: { error: options.message ?? 'Too many requests. Please try again later.' },
        })
    }

    // One bucket for every caller, counting only rejected credentials (401). The per-address limit
    // trusts a header, so anyone who reaches the origin directly can give each attempt a new
    // address; no header splits this one. The price is that enough wrong guesses lock the route
    // for everybody until the window passes, so malformed requests, which say nothing about the
    // password, must not count. It exists to stop password guessing, so it always fails closed.
    function sharedFailureLimit(name: string, limit: number, windowMs: number, message: string) {
        const store = guarded(name, storeFor(name), { failClosed: true })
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
