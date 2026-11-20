import { z } from 'zod'

const MAX_PAGE_SIZE = 200

// Query params are read leniently: a value that cannot be used falls back to the default
// instead of answering 400, so an old or hand-edited link still renders a page. Each one
// has .default() as well as .catch(): only .default() tells the typed client (hono/client)
// that the param may be left out.
export function lenientInt(fallback: number, max = Number.MAX_SAFE_INTEGER) {
    return z.coerce
        .number()
        .transform(Math.trunc)
        .pipe(z.int().refine((value) => value !== 0))
        .transform((value) => Math.min(max, Math.max(1, value)))
        .default(fallback)
        .catch(fallback)
}

export function paginationQuery(defaultLimit = 50) {
    return z.object({ page: lenientInt(1), limit: lenientInt(defaultLimit, MAX_PAGE_SIZE) })
}

export const optionalText = z
    .string()
    .transform((value) => value || undefined)
    .optional()
    .catch(undefined)

export const textList = z
    .string()
    .transform((value) =>
        value
            .split(',')
            .map((part) => part.trim())
            .filter(Boolean),
    )
    .default([])
    .catch([])

export const idList = textList.transform((parts) => parts.map(Number).filter((id) => Number.isSafeInteger(id) && id > 0))

export const flag = z.stringbool().default(false).catch(false)
