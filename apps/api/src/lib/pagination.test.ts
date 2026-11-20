import { describe, expect, test } from 'bun:test'
import { decodeCursor, encodeCursor } from './pagination.ts'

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
