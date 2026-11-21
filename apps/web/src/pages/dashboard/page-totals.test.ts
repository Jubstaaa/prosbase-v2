import { describe, expect, test } from 'bun:test'
import { pageTotals } from './page-totals.ts'

describe('pageTotals', () => {
    test('reads the row count and page count of a loaded page', () => {
        const meta = { page: 2, limit: 20, total: 41, totalPages: 3, hasNextPage: true, hasPrevPage: true }

        expect(pageTotals(meta)).toEqual({ total: 41, totalPages: 3 })
    })

    // One page keeps the pager hidden while the list loads or after it failed.
    test('counts no rows on a single page before a page has loaded', () => {
        expect(pageTotals(undefined)).toEqual({ total: 0, totalPages: 1 })
    })
})
