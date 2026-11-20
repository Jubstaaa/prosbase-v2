import type { PageMeta } from '@prosbase/shared'

// What a dashboard table shows under its title and hands to Pagination. Until a page has
// loaded there is one empty page, which keeps the pager hidden.
export function pageTotals(meta: PageMeta | undefined) {
    return { total: meta?.total ?? 0, totalPages: meta?.totalPages ?? 1 }
}
