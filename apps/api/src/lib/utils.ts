import { z } from 'zod'
import type { CursorResponse, DataFreshness, PaginatedResponse } from '@prosbase/types'

export function fixRole(role: string | undefined): string | undefined {
    if (!role) return undefined
    const map: Record<string, string> = {
        mid: 'MIDDLE',
        bot: 'BOTTOM',
        support: 'UTILITY',
        top: 'TOP',
        jungle: 'JUNGLE',
    }
    return map[role.toLowerCase()] ?? role.toUpperCase()
}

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

export function pageOffset({ page, limit }: { page: number; limit: number }) {
    return (page - 1) * limit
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

export function paginatedResponse<T>(
    data: T[],
    total: number,
    page: number,
    limit: number,
    freshness?: DataFreshness,
): PaginatedResponse<T> {
    const totalPages = Math.ceil(total / limit)
    return {
        data,
        meta: {
            page,
            limit,
            total,
            totalPages,
            hasNextPage: page < totalPages,
            hasPrevPage: page > 1,
            ...(freshness ? { freshness } : {}),
        },
    }
}

// Pagination without an exact COUNT: query limit+1 rows, infer next page from the
// extra row. `total` is synthetic (enough to drive hasNextPage), not an exact count.
export function paginateRows<T>(rows: T[], limit: number, offset: number) {
    const hasMore = rows.length > limit
    const data = hasMore ? rows.slice(0, limit) : rows
    return { data, total: offset + data.length + (hasMore ? 1 : 0) }
}

// Keyset (cursor) pagination — stable on constantly-updating feeds, unlike OFFSET.
// Cursor encodes the last row's sort value + id tiebreaker as "value_id".
export function encodeCursor(value: Date | number, id: number): string {
    const v = value instanceof Date ? value.getTime() : value
    return `${v}_${id}`
}

export function decodeCursor(cursor?: string | null): { value: number; id: number } | null {
    if (!cursor) return null
    const [v, id] = cursor.split('_')
    const nv = Number(v)
    const nid = Number(id)
    // Both halves are compared with integer columns, where a fraction or an out-of-range
    // number makes Postgres reject the whole query.
    if (!Number.isSafeInteger(nv) || !Number.isSafeInteger(nid)) return null
    return { value: nv, id: nid }
}

export function cursorResponse<T>(rows: T[], limit: number, makeCursor: (row: T) => string, freshness?: DataFreshness): CursorResponse<T> {
    const hasMore = rows.length > limit
    const data = hasMore ? rows.slice(0, limit) : rows
    return {
        data,
        meta: {
            limit,
            hasNextPage: hasMore,
            nextCursor: hasMore && data.length > 0 ? makeCursor(data[data.length - 1]!) : null,
            ...(freshness ? { freshness } : {}),
        },
    }
}
