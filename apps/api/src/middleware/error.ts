import type { Context } from 'hono'
import { HTTPException } from 'hono/http-exception'
import { createLogger } from '../logger.ts'

const log = createLogger('api-error')

export function errorHandler(error: Error, c: Context) {
    if (error instanceof HTTPException) return c.json({ error: error.message }, error.status)

    log.error({ err: error, method: c.req.method, path: c.req.path }, 'Unhandled error')
    return c.json({ error: 'Internal server error' }, 500)
}
