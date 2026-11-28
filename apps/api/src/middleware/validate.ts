import type { ZodType } from 'zod'

import { zValidator } from '@hono/zod-validator'
import { z } from 'zod'

import { ValidationError } from '../lib/errors.ts'

type ValidationResult =
    | { error: { issues: z.core.$ZodIssue[] }; success: false }
    | { success: true }

export function formBody<T extends ZodType>(schema: T, error: string) {
    return zValidator('json', schema, result => {
        if (!result.success) throw new ValidationError(error)
    })
}

export function jsonBody<T extends ZodType>(schema: T) {
    return zValidator('json', schema, rejectInvalid('Invalid request body'))
}

export function pathParams<T extends ZodType>(schema: T, error: string) {
    return zValidator('param', schema, result => {
        if (!result.success) throw new ValidationError(error)
    })
}

export function queryParams<T extends ZodType>(schema: T) {
    return zValidator(
        'query',
        z.preprocess(firstValues, schema) as unknown as T,
        rejectInvalid('Invalid query')
    )
}

function firstValues(query: unknown) {
    if (typeof query !== 'object' || query === null) return query
    return Object.fromEntries(
        Object.entries(query).map(([name, value]) => [
            name,
            Array.isArray(value) ? value[0] : value,
        ])
    )
}

function rejectInvalid(fallback: string) {
    return (result: ValidationResult) => {
        if (result.success) return

        const issue = result.error.issues[0]

        if (issue?.code === 'unrecognized_keys' && issue.keys.length)
            throw new ValidationError(
                `Unknown fields: ${issue.keys.join(', ')}`
            )
        const field = issue?.path.join('.')
        throw new ValidationError(
            field ? `${field}: ${issue?.message}` : fallback
        )
    }
}

export const slugParam = pathParams(
    z.object({ slug: z.string() }),
    'Invalid slug'
)
