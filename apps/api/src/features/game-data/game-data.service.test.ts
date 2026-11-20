import { beforeEach, describe, expect, test } from 'bun:test'
import { RANKS, SUMMONER_REGIONS } from '@prosbase/shared'
import { NotFoundError } from '../../lib/errors.ts'
import { answerByTable, database, queriedTable, whereParams, type RecordedQuery } from '../../test/setup.ts'
import {
    getCountries,
    getCountriesPaginated,
    findLeagueBySlug,
    getLeagueBySlug,
    getLeagues,
    getGameVersions,
    getRanks,
    getRegions,
    getTeamBySlug,
    getTeams,
} from './game-data.service.ts'

const isCount = (query: RecordedQuery) =>
    query.calls.some((call) => call.method === 'select' && 'total' in ((call.args[0] as object) ?? {}))

beforeEach(() => {
    database.reset()
})

describe('static lists', () => {
    test('ranks are numbered in ladder order', () => {
        const ranks = getRanks()

        expect(ranks).toHaveLength(RANKS.length)
        expect(ranks[0]).toEqual({ id: RANKS[0], name: RANKS[0], order: 1 })
        expect(ranks.map((r) => r.order)).toEqual(RANKS.map((_, i) => i + 1))
    })

    test('regions are the supported summoner regions', () => {
        expect(getRegions()).toEqual(SUMMONER_REGIONS)
    })
})

describe('countries', () => {
    const COUNTRIES = [{ code: 'de' }, { code: 'kr' }, { code: 'tr' }, { code: 'vn' }]

    test('are named in English from their code', async () => {
        answerByTable({ player_nationalities: () => COUNTRIES })

        expect(await getCountries()).toEqual([
            { code: 'de', name: 'Germany' },
            { code: 'kr', name: 'South Korea' },
            { code: 'tr', name: 'Türkiye' },
            { code: 'vn', name: 'Vietnam' },
        ])
    })

    test('are searched by code or name in any casing', async () => {
        answerByTable({ player_nationalities: () => COUNTRIES })

        expect((await getCountriesPaginated({ search: 'KOREA' })).data.map((c) => c.code)).toEqual(['kr'])
        expect((await getCountriesPaginated({ search: 'vn' })).data.map((c) => c.code)).toEqual(['vn'])
    })

    test('are paginated after searching, with the total of all matches', async () => {
        answerByTable({ player_nationalities: () => COUNTRIES })

        expect(await getCountriesPaginated({ limit: 2, offset: 2 })).toEqual({
            data: [
                { code: 'tr', name: 'Türkiye' },
                { code: 'vn', name: 'Vietnam' },
            ],
            total: 4,
        })
        expect(await getCountriesPaginated({ search: 'nothing like this' })).toEqual({ data: [], total: 0 })
    })
})

describe('getLeagues', () => {
    test('lists official leagues with their active teams and the total', async () => {
        answerByTable({
            leagues: (query) =>
                isCount(query)
                    ? [{ total: 12 }]
                    : [
                          { id: 1, name: 'LCK' },
                          { id: 2, name: 'LEC' },
                      ],
            team_leagues: () => [
                { leagueId: 1, teamId: 10, teamName: 'T1', teamLogo: null, teamSlug: 't1' },
                { leagueId: 1, teamId: 11, teamName: 'Gen.G', teamLogo: null, teamSlug: 'gen-g' },
            ],
        })

        const result = await getLeagues({})

        expect(result.total).toBe(12)
        expect(result.data.map((l) => [l.name, l.teams.map((t: { slug: string }) => t.slug)])).toEqual([
            ['LCK', ['t1', 'gen-g']],
            ['LEC', []],
        ])
    })

    test('no leagues found asks for no teams', async () => {
        const asked = answerByTable({ leagues: (query) => (isCount(query) ? [{ total: 0 }] : []) })

        expect(await getLeagues({ search: 'xyz' })).toEqual({ data: [], total: 0 })
        expect(asked.map(queriedTable)).not.toContain('team_leagues')
    })

    // Short abbreviations are how leagues are typed; they must match without a minimum length.
    test('a search matches the slug exactly or the names as a substring', async () => {
        const asked = answerByTable({ leagues: (query) => (isCount(query) ? [{ total: 0 }] : []) })

        await getLeagues({ search: ' lc ' })

        const params = whereParams(asked[0]!)
        // eslint-disable-next-line @typescript-eslint/no-unsafe-argument -- bun-types types asymmetric matchers as any
        expect(params).toEqual(expect.arrayContaining(['lc', '%lc%']))
        // The count asks for the same rows, so the total matches the list.
        expect(whereParams(asked.at(-1)!)).toEqual(params)
    })
})

describe('getTeams', () => {
    test('lists teams with their leagues and the total', async () => {
        answerByTable({
            teams: (query) =>
                isCount(query)
                    ? [{ total: 2 }]
                    : [
                          { id: 10, name: 'T1' },
                          { id: 20, name: 'G2' },
                      ],
            team_leagues: () => [{ teamId: 10, leagueName: 'LCK', leagueSlug: 'lck' }],
        })

        const result = await getTeams({})

        expect(result.total).toBe(2)
        expect(result.data.map((team) => [team.name, team.leagues])).toEqual([
            ['T1', [{ name: 'LCK', slug: 'lck' }]],
            ['G2', []],
        ])
    })

    test('filters by league slug and search', async () => {
        const asked = answerByTable({ teams: (query) => (isCount(query) ? [{ total: 0 }] : []) })

        await getTeams({ league: 'lck', search: 'T1' })

        // eslint-disable-next-line @typescript-eslint/no-unsafe-argument -- bun-types types asymmetric matchers as any
        expect(whereParams(asked[0]!)).toEqual(expect.arrayContaining(['lck', 'T1', '%T1%']))
    })
})

describe('getLeagueBySlug', () => {
    const ranked = (playerId: number, rankScore: number, leaguePoints: number) => ({
        playerId,
        rosterName: `P${playerId}`,
        slug: `p${playerId}`,
        photo: null,
        role: 'MID',
        teamId: 10,
        teamName: 'T1',
        teamSlug: 't1',
        teamLogo: null,
        region: 'KR',
        rank: 'CHALLENGER I',
        leaguePoints,
        wins: 1,
        losses: 1,
        rankScore,
    })

    test('an unknown league is not found', async () => {
        answerByTable({ leagues: () => [] })

        await expect(getLeagueBySlug('nope')).rejects.toThrow(new NotFoundError('League not found'))
        expect(database.queries).toBe(1)
    })

    test('looking an unknown league up for page meta finds nothing', async () => {
        answerByTable({ leagues: () => [] })

        expect(await findLeagueBySlug('nope')).toBeNull()
    })

    test('shows its teams and its three best players by rank, then LP', async () => {
        answerByTable({
            leagues: () => [{ id: 1, name: 'LCK', slug: 'lck' }],
            team_leagues: (query) =>
                query.path.includes('selectDistinctOn')
                    ? [ranked(1, 10, 500), ranked(2, 20, 100), ranked(3, 10, 900), ranked(4, 5, 2000)]
                    : [{ id: 10, name: 'T1' }],
            player_nationalities: () => [{ playerId: 3, code: 'KR' }],
        })

        const league = await getLeagueBySlug('lck')

        expect(league.teams).toEqual([{ id: 10, name: 'T1' }] as never)
        expect(league.topPlayers.map((p) => p.player.id)).toEqual([2, 3, 1])
        expect(league.topPlayers[1]).toMatchObject({
            region: { code: 'KR' },
            player: { nationalities: [{ code: 'KR' }], team: { id: 10, slug: 't1' } },
        })
    })

    test('a league without players has no top players and asks for no nationalities', async () => {
        const asked = answerByTable({ leagues: () => [{ id: 1 }], team_leagues: () => [] })

        expect((await getLeagueBySlug('lck')).topPlayers).toEqual([])
        expect(asked.map(queriedTable)).not.toContain('player_nationalities')
    })
})

describe('getTeamBySlug', () => {
    test('an unknown or disbanded team is not found', async () => {
        const asked = answerByTable({ teams: () => [] })

        await expect(getTeamBySlug('nope')).rejects.toThrow(new NotFoundError('Team not found'))
        // The slug, among teams that are not disbanded.
        expect(whereParams(asked[0]!)).toEqual(['nope', false])
    })

    // Accounts arrive best first per player, so the first one is the one shown.
    test('shows each player with nationalities and their best account', async () => {
        answerByTable({
            teams: () => [{ id: 10, name: 'T1' }],
            players: () => [
                { id: 1, rosterName: 'Faker' },
                { id: 2, rosterName: 'Sub' },
            ],
            team_leagues: () => [{ id: 1, name: 'LCK' }],
            team_social_links: () => [{ platform: 'TWITTER' }],
            player_nationalities: () => [{ playerId: 1, countryCode: 'KR' }],
            summoners: () => [
                { playerId: 1, rank: 'CHALLENGER I', leaguePoints: 1500, wins: 1, losses: 0, region: 'KR' },
                { playerId: 1, rank: 'MASTER I', leaguePoints: 10, wins: 1, losses: 0, region: 'KR' },
            ],
        })

        const team = await getTeamBySlug('t1')

        expect(team).toMatchObject({ leagues: [{ name: 'LCK' }], socialLinks: [{ platform: 'TWITTER' }] })
        expect(team.players).toEqual([
            {
                id: 1,
                rosterName: 'Faker',
                nationalities: ['KR'],
                summoner: { rank: 'CHALLENGER I', leaguePoints: 1500, wins: 1, losses: 0, region: 'KR' },
            },
            { id: 2, rosterName: 'Sub', nationalities: [], summoner: null },
        ] as never)
    })

    test('an empty roster asks nothing about players', async () => {
        const asked = answerByTable({
            teams: () => [{ id: 10 }],
            players: () => [],
            team_leagues: () => [],
            team_social_links: () => [],
        })

        expect((await getTeamBySlug('t1')).players).toEqual([])
        expect(asked.map(queriedTable)).not.toContain('summoners')
    })
})

describe('getGameVersions', () => {
    test('drops empty versions', async () => {
        answerByTable({ summoners_match_list: () => [{ gameVersion: '16.22.1' }, { gameVersion: null }, { gameVersion: '16.21.4' }] })

        expect(await getGameVersions()).toEqual(['16.22.1', '16.21.4'])
    })
})
