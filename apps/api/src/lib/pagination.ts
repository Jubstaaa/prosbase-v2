import type { CursorResponse, DataFreshness, PaginatedResponse } from '@prosbase/shared'

// Every list the API answers has one of three shapes, and clients read each as it is:
//
//   numbered pages  { data, meta: PageMeta }        public lists (?page=&limit=): paginatedResponse
//   cursor pages    { data, meta: CursorMeta }      feeds that grow at the top (?cursor=&limit=):
//                                                   cursorResponse, so new rows never shift a page
//   admin pages     { data, pagination: PageInfo }  the dashboard's tables: pageInfo
//
// A numbered page and an admin page describe the same position; both come from pageInfo.
// Short lists that are never paged (a player's pentakill videos, popular champions) answer
// `{ data, ... }` without paging fields.

interface PageRequest {
    page: number
    limit: number
}

export interface PageInfo extends PageRequest {
    total: number
    totalPages: number
}

export function pageOffset({ page, limit }: PageRequest) {
    return (page - 1) * limit
}

export function pageInfo({ page, limit }: PageRequest, total: number): PageInfo {
    return { page, limit, total, totalPages: Math.ceil(total / limit) }
}

export function paginatedResponse<T>(
    data: T[],
    total: number,
    page: number,
    limit: number,
    freshness?: DataFreshness,
): PaginatedResponse<T> {
    const info = pageInfo({ page, limit }, total)
    return {
        data,
        meta: {
            ...info,
            hasNextPage: page < info.totalPages,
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

// Takes the limit+1 rows a keyset query asked for; the extra row only says a next page exists.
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
