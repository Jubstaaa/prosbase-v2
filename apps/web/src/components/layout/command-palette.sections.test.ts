import type { SearchResults } from '@prosbase/shared/api'

import { describe, expect, test } from 'bun:test'

import { ddragonImages } from '@/lib/lol/ddragon.ts'

import { buildCommandPaletteSections } from './command-palette.sections.ts'

const ddragon = ddragonImages('15.1.1')

const empty: SearchResults = {
    champions: [],
    leagues: [],
    players: [],
    summoners: [],
    teams: [],
}

describe('buildCommandPaletteSections', () => {
    test('returns no sections when nothing matched', () => {
        expect(buildCommandPaletteSections(empty, ddragon)).toEqual([])
    })

    test('skips empty groups and keeps players before teams', () => {
        const sections = buildCommandPaletteSections(
            {
                ...empty,
                players: [
                    {
                        id: 1,
                        isRetired: false,
                        nationalities: [],
                        photo: null,
                        realName: 'Lee Sang-hyeok',
                        role: 'mid',
                        rosterName: null,
                        slug: 'faker',
                        team: null,
                    },
                ],
                teams: [
                    {
                        id: 2,
                        logo: null,
                        name: 'T1',
                        regionCode: null,
                        shortName: 'T1',
                        slug: 't1',
                    },
                ],
            },
            ddragon
        )

        expect(sections.map(section => section.group)).toEqual([
            'players',
            'teams',
        ])
        expect(sections[0]?.items[0]).toMatchObject({
            hint: 'mid',
            id: 'player-1',
            label: 'Lee Sang-hyeok',
            to: '/player/faker',
        })
        expect(sections[1]?.items[0]).toMatchObject({
            image: null,
            to: '/teams/t1',
        })
    })

    test('links an unclaimed Riot ID to profile creation', () => {
        const [section] = buildCommandPaletteSections(
            {
                ...empty,
                summoners: [
                    {
                        gameName: 'A B',
                        id: 's',
                        leaguePoints: null,
                        player: null,
                        previousName: null,
                        profileIcon: null,
                        rank: 'GOLD',
                        region: 'EUW',
                        tagLine: 'X1',
                    },
                ],
            },
            ddragon
        )

        expect(section?.items[0]).toMatchObject({
            hint: 'GOLD · EUW',
            to: '/create-profile?ghost_name=A%20B%23X1',
        })
    })
})
