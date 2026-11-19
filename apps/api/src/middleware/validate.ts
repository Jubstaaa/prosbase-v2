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

// Public list routes pass schemas whose every field has a .catch() default, so a malformed
// query still gets a page; a 400 is only possible where a schema chooses to be strict.
export function queryParams<T extends ZodType>(schema: T) {
    return zValidator('query', schema, rejectInvalid('Invalid query'))
}

// Keeps each route's own message for a bad id: clients show it, and zod's wording
// ("Too small: expected number to be >0") means nothing to the person reading it.
export function pathParams<T extends ZodType>(schema: T, error: string) {
    return zValidator('param', schema, (result, c) => {
        if (!result.success) return c.json({ error }, 400)
    })
}
