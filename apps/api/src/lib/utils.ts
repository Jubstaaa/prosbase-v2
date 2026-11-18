import type { CursorResponse, DataFreshness, PaginatedResponse } from '@prosbase/types'

export function parseArrayParam(value: string | undefined): number[] {
    if (!value) return []
    return value.split(',').map(Number).filter(Boolean)
}

export function parseStringArrayParam(value: string | undefined): string[] {
    if (!value) return []
    return value
        .split(',')
        .map((part) => part.trim())
        .filter(Boolean)
}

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

function toInt(value: string | undefined, fallback: number) {
    const parsed = Math.trunc(Number(value))
    return Number.isSafeInteger(parsed) && parsed !== 0 ? parsed : fallback
}

export function getPagination(c: { req: { query: (key: string) => string | undefined } }, defaultLimit = 50) {
    const page = Math.max(1, toInt(c.req.query('page'), 1))
    const limit = Math.min(MAX_PAGE_SIZE, Math.max(1, toInt(c.req.query('limit'), defaultLimit)))
    const offset = (page - 1) * limit
    return { page, limit, offset }
}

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
    if (Number.isNaN(nv) || Number.isNaN(nid)) return null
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
