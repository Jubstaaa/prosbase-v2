export function parseArrayParam(value: string | undefined): number[] {
    if (!value) return []
    return value.split(',').map(Number).filter(Boolean)
}

export function parseStringArrayParam(value: string | undefined): string[] {
    if (!value) return []
    return value.split(',').map((part) => part.trim()).filter(Boolean)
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

export function getPagination(c: { req: { query: (key: string) => string | undefined } }) {
    const page = Math.max(1, Number(c.req.query('page')) || 1)
    const limit = Math.min(200, Math.max(1, Number(c.req.query('limit')) || 50))
    const offset = (page - 1) * limit
    return { page, limit, offset }
}

export function paginatedResponse<T>(data: T[], total: number, page: number, limit: number) {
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
