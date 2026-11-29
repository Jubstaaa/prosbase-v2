import { describe, expect, test } from 'bun:test'

import {
    applyFilterChoice,
    filtersFromAddress,
} from './probuilds-feed.utils.ts'

describe('filtersFromAddress', () => {
    test('keeps valid filters and drops invalid values', () => {
        const params = new URLSearchParams(
            'region=EUW&role=mid&rank=GOLD&patch=14.2&championId=64&playerSlug=faker'
        )
        expect(filtersFromAddress(params, {})).toEqual({
            championId: '64',
            patch: '14.2',
            playerSlug: 'faker',
            rank: 'GOLD',
            region: 'EUW',
            role: 'mid',
        })
        expect(
            filtersFromAddress(
                new URLSearchParams(
                    'region=ZZ&role=nope&rank=COPPER&patch=14&championId=x&playerSlug=%20'
                ),
                {}
            )
        ).toEqual({})
    })

    test('ignores keys the caller pins', () => {
        const params = new URLSearchParams('playerSlug=faker&rank=GOLD')
        expect(filtersFromAddress(params, { playerSlug: 'other' })).toEqual({
            rank: 'GOLD',
        })
    })
})

describe('applyFilterChoice', () => {
    test('sets and clears a key without touching the input', () => {
        const base = { rank: 'GOLD' }
        expect(applyFilterChoice(base, 'region', 'EUW')).toEqual({
            rank: 'GOLD',
            region: 'EUW',
        })
        expect(applyFilterChoice(base, 'rank', null)).toEqual({})
        expect(base).toEqual({ rank: 'GOLD' })
    })
})
