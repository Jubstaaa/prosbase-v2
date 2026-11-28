import type { Context } from 'hono'

import { HTTPException } from 'hono/http-exception'

import { DomainError } from '../lib/errors.ts'
import { createLogger } from '../logger.ts'

const log = createLogger('api-error')

export function errorHandler(error: Error, c: Context) {
    if (error instanceof DomainError) {
        if (error.logLevel) {
            log[error.logLevel](
                {
                    err: error,
                    method: c.req.method,
                    path: c.req.path,
                    ...error.context,
                },
                error.logMessage
            )
        }
        return c.json({ error: error.message, ...error.details }, error.status)
    }
    if (error instanceof HTTPException)
        return c.json({ error: error.message }, error.status)

    log.error(
        { err: error, method: c.req.method, path: c.req.path },
        'Unhandled error'
    )
    return c.json({ error: 'Internal server error' }, 500)
}
