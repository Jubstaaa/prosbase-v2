import { describe, expect, test } from 'bun:test'
import { createEntityIndex } from './entity-index.ts'
import type { IndexPlayer, IndexTeam } from './entity-index.ts'

const team = (overrides: Partial<IndexTeam> & Pick<IndexTeam, 'id' | 'name'>): IndexTeam => ({
    shortName: null,
    slug: overrides.name.toLowerCase().replace(/\W+/g, '-'),
    isDisbanded: false,
    isRenamed: false,
    leagueSlugs: [],
    ...overrides,
})
const player = (overrides: Partial<IndexPlayer> & Pick<IndexPlayer, 'id' | 'rosterName'>): IndexPlayer => ({
    slug: overrides.rosterName!.toLowerCase(),
    photo: null,
    role: null,
    teamId: null,
    isRetired: false,
    ...overrides,
})

const teams = [
    team({ id: 1, name: 'Gen.G', shortName: 'GEN', leagueSlugs: ['lck', 'wcs'] }),
    team({ id: 2, name: 'Team Liquid', shortName: 'TL', leagueSlugs: ['lcs'] }),
    team({ id: 3, name: '100 Thieves', shortName: '100T', isDisbanded: true }),
    team({ id: 4, name: 'Barça eSports', shortName: 'BAR', leagueSlugs: ['em'] }),
    team({ id: 5, name: 'Bulls', shortName: 'BAR', leagueSlugs: ['other'] }),
    team({ id: 6, name: 'Bilibili Gaming', shortName: 'BLG', leagueSlugs: ['lpl'] }),
]
const players = [
    player({ id: 10, rosterName: 'Chovy', teamId: 1, role: 'MID' }),
    player({ id: 11, rosterName: 'Koldo', teamId: 4, role: 'JUNGLE' }),
    player({ id: 12, rosterName: 'Bin', teamId: 6, role: 'TOP' }),
    player({ id: 13, rosterName: 'Heroic', role: 'MID' }),
    player({ id: 14, rosterName: 'Heroic', role: 'JUNGLE' }),
    player({ id: 15, rosterName: 'Dardoch', role: 'JUNGLE' }),
    player({ id: 16, rosterName: 'Nako', role: 'MID' }),
]
const index = createEntityIndex(teams, players)

describe('team matching', () => {
    test('exact name, then unique code', () => {
        expect(index.team({ name: 'Bilibili Gaming', code: 'BLG' }, 'lpl')?.id).toBe(6)
        expect(index.team({ name: 'Gen.G Esports', code: 'GEN' }, 'worlds')?.id).toBe(1)
    })

    test('a shared code is settled by the league', () => {
        expect(index.team({ name: 'Barça Esports', code: 'BAR' }, 'emea_masters')?.id).toBe(4)
        expect(index.team({ name: 'Unknown', code: 'BAR' }, 'lck')).toBeNull()
    })

    test('sponsor names resolve to the wiki team', () => {
        expect(index.team({ name: 'Team Liquid Alienware', code: 'TLAW' }, 'lcs')?.id).toBe(2)
    })

    test('a missing code never matches another missing code', () => {
        const withoutCodes = createEntityIndex([team({ id: 7, name: 'Codeless' })], [])
        expect(withoutCodes.team({ name: 'Somebody Else', code: '' }, null)).toBeNull()
    })

    test('a disbanded team is never linked', () => {
        expect(index.team({ name: '100 Thieves', code: '100T' }, 'worlds')).toBeNull()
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
