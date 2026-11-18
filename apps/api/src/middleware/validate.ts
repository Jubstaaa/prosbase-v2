import { zValidator } from '@hono/zod-validator'
import type { ZodType } from 'zod'

export function jsonBody<T extends ZodType>(schema: T) {
    return zValidator('json', schema, (result, c) => {
        if (result.success) return

        const issue = result.error.issues[0]
        const field = issue?.path.join('.')
        return c.json({ error: field ? `${field}: ${issue?.message}` : 'Invalid request body' }, 400)
    })
}
