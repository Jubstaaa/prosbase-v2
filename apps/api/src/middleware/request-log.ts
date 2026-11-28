import type { MiddlewareHandler } from 'hono'

import { createLogger } from '../logger.ts'

const log = createLogger('http')

const UNLOGGED_PATHS = new Set(['/api/health'])

export function requestLog(): MiddlewareHandler {
    return async (c, next) => {
        if (UNLOGGED_PATHS.has(c.req.path)) return next()

        const start = performance.now()
        await next()
        log.info(
            {
                durationMs: Math.round(performance.now() - start),
                method: c.req.method,
                path: c.req.path,
                status: c.res.status,
            },
            'request'
        )
    }
}
