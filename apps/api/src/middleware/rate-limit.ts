import type { Context } from 'hono'
import type Redis from 'ioredis'

import {
    type ClientRateLimitInfo,
    rateLimiter,
    type RedisClient,
    RedisStore,
    type Store,
} from 'hono-rate-limiter'

import { createOutageLogger } from '../lib/outage-logger.ts'
import { createLogger } from '../logger.ts'
import { rateLimitRedis } from '../redis.ts'

const log = createLogger('rate-limit')

function clientKey(c: Context) {
    return c.req.header('cf-connecting-ip') ?? 'shared'
}

const SHARED_KEY = 'everyone'

const REFUSE = Number.MAX_SAFE_INTEGER

export type StoreFactory = (name: string) => Store

interface LimitOptions {
    failClosed?: boolean
    failedOnly?: boolean
    message?: string
}

export function createRateLimits(storeFor: StoreFactory) {
    const outage = createOutageLogger(log)

    function storeFailed(operation: string, name: string, error: unknown) {
        outage.failed(
            { err: error, limiter: name, operation },
            `${operation} failed for ${name}; until the store recovers, fail-open limits are lifted and fail-closed ones refuse every request`
        )
    }

    function storeWorked() {
        outage.worked('Store reachable again')
    }

    function guarded(
        name: string,
        store: Store,
        { failClosed = false }: LimitOptions
    ): Store {
        return {
            async decrement(key) {
                try {
                    await store.decrement(key)
                } catch (error) {
                    storeFailed('Decrement', name, error)
                }
            },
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
            init: options => store.init?.(options),
            ...(store.prefix === undefined ? {} : { prefix: store.prefix }),
            resetKey: key => store.resetKey(key),
        }
    }

    function ipRateLimit(
        name: string,
        limit: number,
        windowMs: number,
        options: LimitOptions = {}
    ) {
        return rateLimiter({
            keyGenerator: clientKey,
            limit,
            message: {
                error:
                    options.message ??
                    'Too many requests. Please try again later.',
            },
            standardHeaders: 'draft-6',
            store: guarded(name, storeFor(name), options),
            windowMs,
            ...(options.failedOnly
                ? {
                      requestWasSuccessful: (c: Context) =>
                          c.res.status !== 401,
                      skipSuccessfulRequests: true,
                  }
                : {}),
        })
    }

    function sharedFailureLimit(
        name: string,
        limit: number,
        windowMs: number,
        message: string
    ) {
        const store = guarded(name, storeFor(name), { failClosed: true })
        const limiter = rateLimiter({
            keyGenerator: () => SHARED_KEY,
            limit,
            message: { error: message },
            requestWasSuccessful: c => c.res.status !== 401,
            skipSuccessfulRequests: true,
            standardHeaders: 'draft-6',
            store,
            windowMs,
        })
        return Object.assign(limiter, {
            reset: () => store.resetKey(SHARED_KEY),
        })
    }

    return { ipRateLimit, sharedFailureLimit }
}

export function ioredisClient(client: Redis): RedisClient {
    return {
        decr: key => client.decr(key),
        del: key => client.del(key),
        evalsha: (sha1, keys, args) =>
            client.evalsha(
                sha1,
                keys.length,
                ...keys,
                ...(args as (number | string)[])
            ) as never,
        scriptLoad: script => client.script('LOAD', script) as Promise<string>,
    }
}

export const { ipRateLimit, sharedFailureLimit } = createRateLimits(
    name =>
        new RedisStore({
            client: ioredisClient(rateLimitRedis),
            prefix: `ratelimit:${name}:`,
        })
)
