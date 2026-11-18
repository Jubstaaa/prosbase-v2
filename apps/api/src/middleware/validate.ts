import { zValidator } from '@hono/zod-validator'
import type { Context } from 'hono'
import type { ZodType } from 'zod'

function rejectInvalid(fallback: string) {
    return (result: { success: true } | { success: false; error: { issues: { path: PropertyKey[]; message: string }[] } }, c: Context) => {
        if (result.success) return

        const issue = result.error.issues[0]
        const field = issue?.path.join('.')
        return c.json({ error: field ? `${field}: ${issue?.message}` : fallback }, 400)
    }
}

export function jsonBody<T extends ZodType>(schema: T) {
    return zValidator('json', schema, rejectInvalid('Invalid request body'))
}

export function queryParams<T extends ZodType>(schema: T) {
    return zValidator('query', schema, rejectInvalid('Invalid query'))
}
