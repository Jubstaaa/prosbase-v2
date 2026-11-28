import { describe, expect, test } from 'bun:test'

import {
    nextAsyncSelectPage,
    resolveOption,
    selectedValuesOf,
    toAsyncSelectPage,
} from './async-select.utils.ts'

describe('toAsyncSelectPage', () => {
    test('wraps a bare array as a single, final page', () => {
        const options = [{ label: 'A', value: 'a' }]
        expect(toAsyncSelectPage(options, 3)).toEqual({
            data: options,
            meta: { hasNextPage: false, page: 3 },
        })
    })

    test('passes a paged result through untouched', () => {
        const page = {
            data: [{ label: 'A', value: 'a' }],
            meta: { hasNextPage: true, page: 1 },
        }
        expect(toAsyncSelectPage(page, 1)).toBe(page)
    })
})

describe('nextAsyncSelectPage', () => {
    test('asks for the following page while the loader reports more', () => {
        expect(
            nextAsyncSelectPage({
                data: [],
                meta: { hasNextPage: true, page: 2 },
            })
        ).toBe(3)
    })

    test('assumes page 1 when the loader leaves the page number out', () => {
        expect(
            nextAsyncSelectPage({ data: [], meta: { hasNextPage: true } })
        ).toBe(2)
    })

    test('stops when there is no next page or no meta at all', () => {
        expect(
            nextAsyncSelectPage({
                data: [],
                meta: { hasNextPage: false, page: 2 },
            })
        ).toBeUndefined()
        expect(nextAsyncSelectPage({ data: [] })).toBeUndefined()
    })
})

describe('selectedValuesOf', () => {
    test('normalises single, multiple and empty values to a list', () => {
        expect(selectedValuesOf('a')).toEqual(['a'])
        expect(selectedValuesOf(['a', 'b'])).toEqual(['a', 'b'])
        expect(selectedValuesOf(null)).toEqual([])
        expect(selectedValuesOf(undefined)).toEqual([])
        expect(selectedValuesOf('')).toEqual([])
    })
})

describe('resolveOption', () => {
    test('uses the loaded option and falls back to the raw value', () => {
        const map = new Map([
            ['1', { imageUrl: 'logo.png', label: 'T1', value: '1' }],
        ])
        expect(resolveOption(map, '1')).toEqual({
            imageUrl: 'logo.png',
            label: 'T1',
            value: '1',
        })
        expect(resolveOption(map, '2')).toEqual({ label: '2', value: '2' })
    })
})
