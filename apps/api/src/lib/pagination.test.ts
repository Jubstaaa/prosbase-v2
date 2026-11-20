import { describe, expect, test } from 'bun:test'
import { cursorResponse, decodeCursor, encodeCursor, pageInfo, paginatedResponse } from './pagination.ts'

describe('cursor', () => {
    test('round-trips a date and an id', () => {
        const at = new Date('2026-01-01T00:00:00Z')
        expect(decodeCursor(encodeCursor(at, 42))).toEqual({ value: at.getTime(), id: 42 })
    })

    // Both halves are bound to integer columns, where anything else fails the whole query.
    test('refuses halves that are not integers', () => {
        for (const cursor of ['1.5_2', '1_2.5', 'abc_1', '1e400_1']) expect(decodeCursor(cursor)).toBeNull()
    })
})

// The exact shapes clients read; the key order is part of the bytes they receive.
describe('response shapes', () => {
    test('a numbered page carries its position and both neighbours', () => {
        expect(JSON.stringify(paginatedResponse(['a', 'b'], 5, 2, 2))).toBe(
            '{"data":["a","b"],"meta":{"page":2,"limit":2,"total":5,"totalPages":3,"hasNextPage":true,"hasPrevPage":true}}',
        )
    })

    test('freshness rides in the page meta only when given', () => {
        const freshness = { updatedAt: null, scope: 'EUW' }
        expect(paginatedResponse([], 0, 1, 50, freshness).meta.freshness).toBe(freshness)
        expect(paginatedResponse([], 0, 1, 50).meta).not.toHaveProperty('freshness')
    })

    test('the admin dashboard reads a bare page summary', () => {
        expect(JSON.stringify(pageInfo({ page: 1, limit: 20 }, 41))).toBe('{"page":1,"limit":20,"total":41,"totalPages":3}')
    })

    test('a cursor page points at its last row, and nowhere once the extra row is gone', () => {
        const rows = [{ id: 3 }, { id: 2 }, { id: 1 }]
        const cursor = (row: { id: number }) => `c${row.id}`

        expect(JSON.stringify(cursorResponse(rows, 2, cursor))).toBe(
            '{"data":[{"id":3},{"id":2}],"meta":{"limit":2,"hasNextPage":true,"nextCursor":"c2"}}',
        )
        expect(cursorResponse(rows.slice(0, 2), 2, cursor).meta).toEqual({ limit: 2, hasNextPage: false, nextCursor: null })
    })
})
