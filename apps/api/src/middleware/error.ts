import type { Context } from 'hono'
import { HTTPException } from 'hono/http-exception'

export function errorHandler(error: Error, c: Context) {
    if (error instanceof HTTPException) return c.json({ error: error.message }, error.status)

    console.error('[API Error]', error)
    return c.json({ error: 'Internal server error' }, 500)
}
