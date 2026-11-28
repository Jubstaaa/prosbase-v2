import { z } from 'zod'

const MAX_PAGE_SIZE = 200

export function lenientInt(fallback: number, max = Number.MAX_SAFE_INTEGER) {
    return z.coerce
        .number()
        .transform(Math.trunc)
        .pipe(z.int().refine(value => value !== 0))
        .transform(value => Math.min(max, Math.max(1, value)))
        .default(fallback)
        .catch(fallback)
}

export function paginationQuery(defaultLimit = 50) {
    return z.object({
        limit: lenientInt(defaultLimit, MAX_PAGE_SIZE),
        page: lenientInt(1),
    })
}

export const optionalText = z
    .string()
    .transform(value => value || undefined)
    .optional()
    .catch(undefined)

export const textList = z
    .string()
    .transform(value =>
        value
            .split(',')
            .map(part => part.trim())
            .filter(Boolean)
    )
    .default([])
    .catch([])

export const idList = textList.transform(parts =>
    parts.map(Number).filter(id => Number.isSafeInteger(id) && id > 0)
)

export const flag = z.stringbool().default(false).catch(false)
