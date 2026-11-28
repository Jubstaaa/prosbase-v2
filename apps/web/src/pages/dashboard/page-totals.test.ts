import { describe, expect, test } from 'bun:test'

import { pageTotals } from './page-totals.ts'

describe('pageTotals', () => {
    test('reads the row count and page count of a loaded page', () => {
        const meta = {
            hasNextPage: true,
            hasPrevPage: true,
            limit: 20,
            page: 2,
            total: 41,
            totalPages: 3,
        }

        expect(pageTotals(meta)).toEqual({ total: 41, totalPages: 3 })
    })

    test('counts no rows on a single page before a page has loaded', () => {
        expect(pageTotals(undefined)).toEqual({ total: 0, totalPages: 1 })
    })
})
