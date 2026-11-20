import { describe, expect, test } from 'bun:test'
import { Constants } from 'twisted'
import { SUMMONER_REGIONS } from '@prosbase/shared'
import { toAccountRegionGroup, toRegion, toRegionGroup } from './client.ts'

describe('toRegion', () => {
    test('knows every region the site lists, by code and by platform id', () => {
        for (const { code, region } of SUMMONER_REGIONS) {
            expect(toRegion(code)).toBe(toRegion(region))
        }
        expect(toRegion('KR')).toBe(Constants.Regions.KOREA)
        expect(toRegion('euw1')).toBe(Constants.Regions.EU_WEST)
    })

    test('ignores case', () => {
        expect(toRegion('Kr')).toBe(Constants.Regions.KOREA)
        expect(toRegion('NA1')).toBe(Constants.Regions.AMERICA_NORTH)
    })

    // Regression: an unknown region fell back to EUW, so a typo queried the wrong server
    // and could come back with a different account's data.
    test.each(['atlantis', '', 'EUW/../x'])('rejects %p instead of falling back to EUW', (region) => {
        expect(() => toRegion(region)).toThrow('Unknown Riot region')
        expect(() => toRegionGroup(region)).toThrow('Unknown Riot region')
        expect(() => toAccountRegionGroup(region)).toThrow('Unknown Riot region')
    })
})
