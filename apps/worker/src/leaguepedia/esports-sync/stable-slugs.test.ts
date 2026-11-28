import { describe, expect, test } from 'bun:test'

import { assignStableSlugs } from './stable-slugs.ts'

describe('assignStableSlugs', () => {
    test('gives a first run the base slug, then numbered ones in id order', () => {
        const slugs = assignStableSlugs(
            [
                { base: 'gen-g', id: 9 },
                { base: 'gen-g', id: 3 },
                { base: 't1', id: 5 },
            ],
            new Map()
        )

        expect(slugs).toEqual(
            new Map([
                [3, 'gen-g'],
                [5, 't1'],
                [9, 'gen-g-1'],
            ])
        )
    })

    test('keeps a numbered slug when the row that held the base one is gone', () => {
        expect(
            assignStableSlugs(
                [{ base: 'gen-g', id: 9 }],
                new Map([[9, 'gen-g-1']])
            )
        ).toEqual(new Map([[9, 'gen-g-1']]))
    })

    test('gives a new row with a lower id the next free slug instead of taking an existing one', () => {
        const slugs = assignStableSlugs(
            [
                { base: 't1', id: 2 },
                { base: 't1', id: 10 },
            ],
            new Map([[10, 't1']])
        )

        expect(slugs).toEqual(
            new Map([
                [2, 't1-1'],
                [10, 't1'],
            ])
        )
    })

    test('moves a renamed row to its new base and frees its old slug', () => {
        const slugs = assignStableSlugs(
            [
                { base: 'new-name', id: 1 },
                { base: 'old-name', id: 2 },
            ],
            new Map([[1, 'old-name']])
        )

        expect(slugs).toEqual(
            new Map([
                [1, 'new-name'],
                [2, 'old-name'],
            ])
        )
    })

    test('does not hand out a slug another row holds, whatever its case', () => {
        expect(
            assignStableSlugs(
                [{ base: 'faker', id: 4 }],
                new Map([[1, 'Faker']])
            ).get(4)
        ).toBe('faker-1')
    })

    test('skips rows without an id', () => {
        expect(
            assignStableSlugs([{ base: 'nobody', id: 0 }], new Map())
        ).toEqual(new Map())
    })
})
