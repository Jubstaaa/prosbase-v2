import { zValidator } from '@hono/zod-validator'
import type { Context } from 'hono'
import { validator } from 'hono/validator'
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

// Names the query params a route reads so the typed client (hono/client) can send them,
// without rejecting anything: these routes parse their own params leniently and must keep
// answering malformed queries with defaults rather than a 400.
export function declaredQuery<const K extends string>(names: readonly K[]) {
    return validator('query', (query) => {
        const declared: Partial<Record<K, string | string[]>> = {}
        for (const name of names) {
            if (name in query) declared[name] = query[name]
        }
        return declared
    })
}
