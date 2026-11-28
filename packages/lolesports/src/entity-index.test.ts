import { describe, expect, test } from 'bun:test'

import type { IndexPlayer, IndexTeam } from './entity-index.ts'

import { createEntityIndex } from './entity-index.ts'

const team = (
    overrides: Partial<IndexTeam> & Pick<IndexTeam, 'id' | 'name'>
): IndexTeam => ({
    isDisbanded: false,
    isRenamed: false,
    leagueSlugs: [],
    shortName: null,
    slug: overrides.name.toLowerCase().replaceAll(/\W+/g, '-'),
    ...overrides,
})
const player = (
    overrides: Partial<IndexPlayer> & Pick<IndexPlayer, 'id' | 'rosterName'>
): IndexPlayer => ({
    isRetired: false,
    photo: null,
    role: null,
    slug: overrides.rosterName!.toLowerCase(),
    teamId: null,
    ...overrides,
})

const teams = [
    team({
        id: 1,
        leagueSlugs: ['lck', 'wcs'],
        name: 'Gen.G',
        shortName: 'GEN',
    }),
    team({ id: 2, leagueSlugs: ['lcs'], name: 'Team Liquid', shortName: 'TL' }),
    team({ id: 3, isDisbanded: true, name: '100 Thieves', shortName: '100T' }),
    team({
        id: 4,
        leagueSlugs: ['em'],
        name: 'Barça eSports',
        shortName: 'BAR',
    }),
    team({ id: 5, leagueSlugs: ['other'], name: 'Bulls', shortName: 'BAR' }),
    team({
        id: 6,
        leagueSlugs: ['lpl'],
        name: 'Bilibili Gaming',
        shortName: 'BLG',
    }),
]
const players = [
    player({ id: 10, role: 'MID', rosterName: 'Chovy', teamId: 1 }),
    player({ id: 11, role: 'JUNGLE', rosterName: 'Koldo', teamId: 4 }),
    player({ id: 12, role: 'TOP', rosterName: 'Bin', teamId: 6 }),
    player({ id: 13, role: 'MID', rosterName: 'Heroic' }),
    player({ id: 14, role: 'JUNGLE', rosterName: 'Heroic' }),
    player({ id: 15, role: 'JUNGLE', rosterName: 'Dardoch' }),
    player({ id: 16, role: 'MID', rosterName: 'Nako' }),
]
const index = createEntityIndex(teams, players)

describe('team matching', () => {
    test('exact name, then unique code', () => {
        expect(
            index.team({ code: 'BLG', name: 'Bilibili Gaming' }, 'lpl')?.id
        ).toBe(6)
        expect(
            index.team({ code: 'GEN', name: 'Gen.G Esports' }, 'worlds')?.id
        ).toBe(1)
    })

    test('a shared code is settled by the league', () => {
        expect(
            index.team({ code: 'BAR', name: 'Barça Esports' }, 'emea_masters')
                ?.id
        ).toBe(4)
        expect(index.team({ code: 'BAR', name: 'Unknown' }, 'lck')).toBeNull()
    })

    test('sponsor names resolve to the wiki team', () => {
        expect(
            index.team({ code: 'TLAW', name: 'Team Liquid Alienware' }, 'lcs')
                ?.id
        ).toBe(2)
    })

    test('a missing code never matches another missing code', () => {
        const withoutCodes = createEntityIndex(
            [team({ id: 7, name: 'Codeless' })],
            []
        )
        expect(
            withoutCodes.team({ code: '', name: 'Somebody Else' }, null)
        ).toBeNull()
    })

    test('a disbanded team is never linked', () => {
        expect(
            index.team({ code: '100T', name: '100 Thieves' }, 'worlds')
        ).toBeNull()
    })
})

describe('player matching', () => {
    test('exact and look-alike names on the roster', () => {
        expect(index.player('Chovy', 'mid', teams[0]!)?.id).toBe(10)
        expect(index.player('KoIdo', 'jungle', teams[3]!)?.id).toBe(11)
    })

    test('off-roster fallback only when it cannot be a namesake', () => {
        expect(index.player('Dardoch', 'jungle', null)?.id).toBe(15)
        expect(index.player('Heroic', 'mid', null)?.id).toBe(13)
        expect(index.player('Heroic', 'support', null)).toBeNull()
        expect(index.player('Nako', 'bottom', null)).toBeNull()
    })

    test('unknown players stay unlinked', () => {
        expect(index.player('Nobody', 'top', teams[0]!)).toBeNull()
    })
})
