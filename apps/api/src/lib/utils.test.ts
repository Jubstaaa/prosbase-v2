import { describe, expect, test } from 'bun:test'
import { getPagination } from './utils.ts'

function paginate(query: Record<string, string>, defaultLimit?: number) {
    return getPagination({ req: { query: (key) => query[key] } }, defaultLimit)
}

describe('getPagination', () => {
    test('defaults to the first page of 50', () => {
        expect(paginate({})).toEqual({ page: 1, limit: 50, offset: 0 })
    })

    test('uses the caller default when no limit is given', () => {
        expect(paginate({}, 20)).toEqual({ page: 1, limit: 20, offset: 0 })
        expect(paginate({ limit: '5' }, 20).limit).toBe(5)
    })

    test('derives the offset from page and limit', () => {
        expect(paginate({ page: '3', limit: '25' })).toEqual({ page: 3, limit: 25, offset: 50 })
    })

    test('caps the limit at 200', () => {
        expect(paginate({ limit: '1000000' }).limit).toBe(200)
        expect(paginate({ limit: 'Infinity' }).limit).toBe(50)
    })

    test('never produces a page below 1 or a negative offset', () => {
        expect(paginate({ page: '0' })).toEqual({ page: 1, limit: 50, offset: 0 })
        expect(paginate({ page: '-4' })).toEqual({ page: 1, limit: 50, offset: 0 })
    })

    test('falls back on values that are not numbers', () => {
        expect(paginate({ page: 'abc', limit: 'abc' })).toEqual({ page: 1, limit: 50, offset: 0 })
        expect(paginate({ page: '', limit: '' })).toEqual({ page: 1, limit: 50, offset: 0 })
    })

    test('clamps a non-positive limit and truncates fractions', () => {
        expect(paginate({ limit: '-3' }).limit).toBe(1)
        expect(paginate({ limit: '0' }).limit).toBe(50)
        expect(paginate({ page: '2.9', limit: '10.5' })).toEqual({ page: 2, limit: 10, offset: 10 })
    })

    test('ignores a page too large to be an exact integer', () => {
        expect(paginate({ page: '1e300' }).page).toBe(1)
    })
})
