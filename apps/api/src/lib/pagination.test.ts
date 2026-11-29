import { describe, expect, test } from 'bun:test'

import {
    cursorResponse,
    decodeCursor,
    encodeCursor,
    paginatedResponse,
} from './pagination.ts'

describe('cursor', () => {
    test('round-trips a date and an id', () => {
        const at = new Date('2026-01-01T00:00:00Z')
        expect(decodeCursor(encodeCursor(at, 42))).toEqual({
            id: 42,
            value: at.getTime(),
        })
    })

    test('refuses halves that are not integers', () => {
        for (const cursor of ['1.5_2', '1_2.5', 'abc_1', '1e400_1'])
            expect(decodeCursor(cursor)).toBeNull()
    })
})

describe('response shapes', () => {
    test('a numbered page carries its position and both neighbours', () => {
        expect(
            JSON.stringify(
                paginatedResponse({
                    data: ['a', 'b'],
                    limit: 2,
                    page: 2,
                    total: 5,
                })
            )
        ).toBe(
            '{"data":["a","b"],"meta":{"hasNextPage":true,"hasPrevPage":true,"limit":2,"page":2,"total":5,"totalPages":3}}'
        )
    })

    test('freshness rides in the page meta only when given', () => {
        const freshness = { scope: 'EUW', updatedAt: null }
        expect(
            paginatedResponse({
                data: [],
                freshness,
                limit: 50,
                page: 1,
                total: 0,
            }).meta.freshness
        ).toBe(freshness)
        expect(
            paginatedResponse({ data: [], limit: 50, page: 1, total: 0 }).meta
        ).not.toHaveProperty('freshness')
    })

    test('a cursor page points at its last row, and nowhere once the extra row is gone', () => {
        const rows = [{ id: 3 }, { id: 2 }, { id: 1 }]
        const cursor = (row: { id: number }) => `c${row.id}`

        expect(JSON.stringify(cursorResponse(rows, 2, cursor))).toBe(
            '{"data":[{"id":3},{"id":2}],"meta":{"hasNextPage":true,"limit":2,"nextCursor":"c2"}}'
        )
        expect(cursorResponse(rows.slice(0, 2), 2, cursor).meta).toEqual({
            hasNextPage: false,
            limit: 2,
            nextCursor: null,
        })
    })
})
