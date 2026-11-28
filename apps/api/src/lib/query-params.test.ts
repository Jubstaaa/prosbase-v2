import { describe, expect, test } from 'bun:test'

import { pageOffset } from './pagination.ts'
import {
    flag,
    idList,
    optionalText,
    paginationQuery,
    textList,
} from './query-params.ts'

function paginate(query: Record<string, string>, defaultLimit?: number) {
    const { limit, page } = paginationQuery(defaultLimit).parse(query)
    return { limit, offset: pageOffset({ limit, page }), page }
}

describe('paginationQuery', () => {
    test('defaults to the first page of 50', () => {
        expect(paginate({})).toEqual({ limit: 50, offset: 0, page: 1 })
    })

    test('uses the caller default when no limit is given', () => {
        expect(paginate({}, 20)).toEqual({ limit: 20, offset: 0, page: 1 })
        expect(paginate({ limit: '5' }, 20).limit).toBe(5)
    })

    test('derives the offset from page and limit', () => {
        expect(paginate({ limit: '25', page: '3' })).toEqual({
            limit: 25,
            offset: 50,
            page: 3,
        })
    })

    test('caps the limit at 200', () => {
        expect(paginate({ limit: '1000000' }).limit).toBe(200)
        expect(paginate({ limit: 'Infinity' }).limit).toBe(50)
    })

    test('never produces a page below 1 or a negative offset', () => {
        expect(paginate({ page: '0' })).toEqual({
            limit: 50,
            offset: 0,
            page: 1,
        })
        expect(paginate({ page: '-4' })).toEqual({
            limit: 50,
            offset: 0,
            page: 1,
        })
    })

    test('falls back on values that are not numbers', () => {
        expect(paginate({ limit: 'abc', page: 'abc' })).toEqual({
            limit: 50,
            offset: 0,
            page: 1,
        })
        expect(paginate({ limit: '', page: '' })).toEqual({
            limit: 50,
            offset: 0,
            page: 1,
        })
    })

    test('clamps a non-positive limit and truncates fractions', () => {
        expect(paginate({ limit: '-3' }).limit).toBe(1)
        expect(paginate({ limit: '0' }).limit).toBe(50)
        expect(paginate({ limit: '10.5', page: '2.9' })).toEqual({
            limit: 10,
            offset: 10,
            page: 2,
        })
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
