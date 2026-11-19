import type { MiddlewareHandler } from 'hono'
import { createLogger } from '../logger.ts'

const log = createLogger('http')

// The compose healthcheck calls it every 10 seconds; logging it would bury real traffic.
const UNLOGGED_PATHS = new Set(['/api/health'])

// One line per request, written after the response so it carries status and duration.
// hono/logger prints two free-text lines per request instead, which nothing can filter on.
export function requestLog(): MiddlewareHandler {
    return async (c, next) => {
        if (UNLOGGED_PATHS.has(c.req.path)) return next()

        const start = performance.now()
        await next()
        log.info(
            { method: c.req.method, path: c.req.path, status: c.res.status, durationMs: Math.round(performance.now() - start) },
            'request',
        )
    }
}
