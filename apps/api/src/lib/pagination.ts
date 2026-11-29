import type {
    CursorResponse,
    DataFreshness,
    PaginatedResponse,
} from '@prosbase/shared/api'

interface PageRequest {
    limit: number
    page: number
}

interface PaginatedOptions<T> {
    data: T[]
    freshness?: DataFreshness
    limit: number
    page: number
    total: number
}

export function cursorResponse<T>(
    rows: T[],
    limit: number,
    makeCursor: (row: T) => string,
    freshness?: DataFreshness
): CursorResponse<T> {
    const hasMore = rows.length > limit
    const data = hasMore ? rows.slice(0, limit) : rows
    const last = data.at(-1)
    return {
        data,
        meta: {
            hasNextPage: hasMore,
            limit,
            nextCursor: hasMore && last !== undefined ? makeCursor(last) : null,
            ...(freshness ? { freshness } : {}),
        },
    }
}

export function decodeCursor(
    cursor?: null | string
): null | { id: number; value: number } {
    if (!cursor) return null
    const [v, id] = cursor.split('_')
    const nv = Number(v)
    const nid = Number(id)

    if (!Number.isSafeInteger(nv) || !Number.isSafeInteger(nid)) return null
    return { id: nid, value: nv }
}

export function encodeCursor(value: Date | number, id: number): string {
    const v = value instanceof Date ? value.getTime() : value
    return `${v}_${id}`
}

export function pageOffset({ limit, page }: PageRequest) {
    return (page - 1) * limit
}

export function paginatedResponse<T>({
    data,
    freshness,
    limit,
    page,
    total,
}: PaginatedOptions<T>): PaginatedResponse<T> {
    const totalPages = Math.ceil(total / limit)
    return {
        data,
        meta: {
            hasNextPage: page < totalPages,
            hasPrevPage: page > 1,
            limit,
            page,
            total,
            totalPages,
            ...(freshness ? { freshness } : {}),
        },
    }
}

export function paginateRows<T>(rows: T[], limit: number, offset: number) {
    const hasMore = rows.length > limit
    const data = hasMore ? rows.slice(0, limit) : rows
    return { data, total: offset + data.length + (hasMore ? 1 : 0) }
}
