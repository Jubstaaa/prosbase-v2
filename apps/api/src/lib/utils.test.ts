import { describe, expect, test } from 'bun:test'
import { decodeCursor, encodeCursor, flag, idList, optionalText, pageOffset, paginationQuery, textList } from './utils.ts'

function paginate(query: Record<string, string>, defaultLimit?: number) {
    const { page, limit } = paginationQuery(defaultLimit).parse(query)
    return { page, limit, offset: pageOffset({ page, limit }) }
}

describe('paginationQuery', () => {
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

describe('list params', () => {
    test('split on commas, trimmed, without empty parts', () => {
        expect(textList.parse('EUW, KR,,')).toEqual(['EUW', 'KR'])
        expect(textList.parse(undefined)).toEqual([])
    })

    test('id lists keep only positive integers', () => {
        expect(idList.parse('3,abc,0,-2,1.5,7')).toEqual([3, 7])
        expect(idList.parse(['1', '2'])).toEqual([])
    })

    test('blank text is the same as no text', () => {
        expect(optionalText.parse('')).toBeUndefined()
        expect(optionalText.parse(['a', 'b'])).toBeUndefined()
        expect(optionalText.parse('faker')).toBe('faker')
    })

    test('a flag is false unless it reads as true', () => {
        expect(flag.parse('true')).toBe(true)
        expect(flag.parse('false')).toBe(false)
        expect(flag.parse('maybe')).toBe(false)
        expect(flag.parse(undefined)).toBe(false)
    })
})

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
