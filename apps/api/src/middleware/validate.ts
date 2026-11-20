import { zValidator } from '@hono/zod-validator'
import { z } from 'zod'
import type { ZodType } from 'zod'
import { ValidationError } from '../lib/errors.ts'

interface ValidationIssue {
    code: string
    path: PropertyKey[]
    message: string
    keys?: string[]
}

type ValidationResult = { success: true } | { success: false; error: { issues: ValidationIssue[] } }

function rejectInvalid(fallback: string) {
    return (result: ValidationResult) => {
        if (result.success) return

        const issue = result.error.issues[0]
        // The names are the client's own field names, so they reveal nothing it did not send.
        if (issue?.code === 'unrecognized_keys' && issue.keys?.length) throw new ValidationError(`Unknown fields: ${issue.keys.join(', ')}`)
        const field = issue?.path.join('.')
        throw new ValidationError(field ? `${field}: ${issue?.message}` : fallback)
    }
}

export function jsonBody<T extends ZodType>(schema: T) {
    return zValidator('json', schema, rejectInvalid('Invalid request body'))
}

// A form shows one message for the whole form rather than zod's wording for the first field.
export function formBody<T extends ZodType>(schema: T, error: string) {
    return zValidator('json', schema, (result) => {
        if (!result.success) throw new ValidationError(error)
    })
}

// A repeated param (?q=a&q=b) arrives as an array. Only its first value is read, the one
// c.req.query() returns, so a cache key built from the raw query always names the response
// the handler computes; otherwise ?q=a&q=b could store the default's answer under "a".
function firstValues(query: unknown) {
    if (typeof query !== 'object' || query === null) return query
    return Object.fromEntries(Object.entries(query).map(([name, value]) => [name, Array.isArray(value) ? value[0] : value]))
}

// Public list routes pass schemas whose every field has a .catch() default, so a malformed
// query still gets a page; a 400 is only possible where a schema chooses to be strict.
export function queryParams<T extends ZodType>(schema: T) {
    // Typed as the schema itself so the typed client keeps seeing its params; the
    // preprocess step only narrows what the schema is given.
    return zValidator('query', z.preprocess(firstValues, schema) as unknown as T, rejectInvalid('Invalid query'))
}

// Keeps each route's own message for a bad id: clients show it, and zod's wording
// ("Too small: expected number to be >0") means nothing to the person reading it.
export function pathParams<T extends ZodType>(schema: T, error: string) {
    return zValidator('param', schema, (result) => {
        if (!result.success) throw new ValidationError(error)
    })
}

// A matched `:slug` is never empty, so this never rejects; it types the slug for the
// handler and the typed client.
export const slugParam = pathParams(z.object({ slug: z.string() }), 'Invalid slug')
