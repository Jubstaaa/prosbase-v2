import type { SearchSummonerResult } from '@prosbase/shared/api'

import { describe, expect, test } from 'bun:test'

import { summonerHref, summonerSubtitle } from './search-results.ts'

const base: SearchSummonerResult = {
    gameName: 'Faker',
    id: 's1',
    leaguePoints: null,
    player: null,
    previousName: null,
    profileIcon: null,
    rank: null,
    region: 'KR',
    tagLine: 'KR1',
}

describe('summonerHref', () => {
    test('links a known player to their profile', () => {
        const player = { photo: null, rosterName: 'Faker', slug: 'faker' }
        expect(summonerHref({ ...base, player })).toBe('/player/faker')
    })

    test('links an unclaimed Riot ID to profile creation with the id encoded', () => {
        expect(summonerHref(base)).toBe(
            '/create-profile?ghost_name=Faker%23KR1'
        )
    })
})

describe('summonerSubtitle', () => {
    test('shows the former name and region for a renamed account', () => {
        expect(summonerSubtitle({ ...base, previousName: 'Old' })).toBe(
            'formerly Old · KR'
        )
    })

    test('joins roster name, rank and region, skipping what is missing', () => {
        expect(summonerSubtitle(base)).toBe('KR')
        const player = { photo: null, rosterName: 'Faker', slug: 'faker' }
        expect(summonerSubtitle({ ...base, player })).toBe('Faker · KR')
    })
})
