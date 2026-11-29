import type { PageMeta } from '@prosbase/shared/api'

export function pageTotals(
    meta: Pick<PageMeta, 'total' | 'totalPages'> | undefined
) {
    return { total: meta?.total ?? 0, totalPages: meta?.totalPages ?? 1 }
}
