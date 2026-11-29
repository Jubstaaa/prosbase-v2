import { describe, expect, test } from 'bun:test'

import { classifyPlacementLabel } from './overview-summary.ts'

describe('classifyPlacementLabel', () => {
    test('reads a role case-insensitively', () => {
        expect(classifyPlacementLabel('jungle')).toEqual({ kind: 'role' })
        expect(classifyPlacementLabel('ADC')).toEqual({ kind: 'role' })
    })

    test('reads role/country pairs', () => {
        expect(classifyPlacementLabel('mid/KR')).toEqual({
            country: 'KR',
            kind: 'role-country',
            role: 'mid',
        })
    })

    test('reads two or three upper-case letters as a country', () => {
        expect(classifyPlacementLabel('KR')).toEqual({ kind: 'country' })
        expect(classifyPlacementLabel('USA')).toEqual({ kind: 'country' })
    })

    test('reads a lower-case region code as a region', () => {
        expect(classifyPlacementLabel('euw')).toEqual({ kind: 'region' })
    })

    test('has no icon for anything else', () => {
        expect(classifyPlacementLabel('GB!')).toEqual({ kind: 'none' })
        expect(classifyPlacementLabel('-')).toEqual({ kind: 'none' })
        expect(classifyPlacementLabel('foo/KR')).toEqual({ kind: 'none' })
    })
})
