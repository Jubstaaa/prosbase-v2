import { RANKS, SUMMONER_REGIONS } from '@prosbase/shared/constants'
import { beforeEach, describe, expect, test } from 'bun:test'

import { NotFoundError } from '../../lib/errors.ts'
import {
    answerByTable,
    database,
    queriedTable,
    type RecordedQuery,
    whereParams,
} from '../../test/setup.ts'
import {
    findLeagueBySlug,
    getCountries,
    getLeagueBySlug,
    getLeagues,
    getRanks,
    getRegions,
    getTeamBySlug,
    getTeams,
} from './game-data.service.ts'

const FIRST_PAGE = { limit: 50, offset: 0 }

const isCount = (query: RecordedQuery) =>
    query.calls.some(
        call =>
            call.method === 'select' &&
            'total' in ((call.args[0] as null | object | undefined) ?? {})
    )

beforeEach(() => {
    database.reset()
})

describe('static lists', () => {
    test('ranks are numbered in ladder order', () => {
        const ranks = getRanks()

        expect(ranks).toHaveLength(RANKS.length)
        expect(ranks[0]).toEqual({ id: RANKS[0], name: RANKS[0], order: 1 })
        expect(ranks.map(r => r.order)).toEqual(RANKS.map((_, i) => i + 1))
    })

    test('regions are the supported summoner regions', () => {
        expect(getRegions()).toEqual(SUMMONER_REGIONS)
    })
})

describe('countries', () => {
    const COUNTRIES = [
        { code: 'de' },
        { code: 'kr' },
        { code: 'tr' },
        { code: 'vn' },
    ]

    test('are named in English from their code', async () => {
        answerByTable({ player_nationalities: () => COUNTRIES })

        expect((await getCountries(FIRST_PAGE)).data).toEqual([
            { code: 'de', name: 'Germany' },
            { code: 'kr', name: 'South Korea' },
            { code: 'tr', name: 'Türkiye' },
            { code: 'vn', name: 'Vietnam' },
        ])
    })

    test('are searched by code or name in any casing', async () => {
        answerByTable({ player_nationalities: () => COUNTRIES })

        expect(
            (await getCountries({ ...FIRST_PAGE, search: 'KOREA' })).data.map(
                c => c.code
            )
        ).toEqual(['kr'])
        expect(
            (await getCountries({ ...FIRST_PAGE, search: 'vn' })).data.map(
                c => c.code
            )
        ).toEqual(['vn'])
    })

    test('are paginated after searching, with the total of all matches', async () => {
        answerByTable({ player_nationalities: () => COUNTRIES })

        expect(await getCountries({ limit: 2, offset: 2 })).toEqual({
            data: [
                { code: 'tr', name: 'Türkiye' },
                { code: 'vn', name: 'Vietnam' },
            ],
            total: 4,
        })
        expect(
            await getCountries({ ...FIRST_PAGE, search: 'nothing like this' })
        ).toEqual({ data: [], total: 0 })
    })
})

describe('getLeagues', () => {
    test('lists official leagues with their active teams and the total', async () => {
        answerByTable({
            leagues: query =>
                isCount(query)
                    ? [{ total: 12 }]
                    : [
                          { id: 1, name: 'LCK' },
                          { id: 2, name: 'LEC' },
                      ],
            team_leagues: () => [
                {
                    leagueId: 1,
                    teamId: 10,
                    teamLogo: null,
                    teamName: 'T1',
                    teamSlug: 't1',
                },
                {
                    leagueId: 1,
                    teamId: 11,
                    teamLogo: null,
                    teamName: 'Gen.G',
                    teamSlug: 'gen-g',
                },
            ],
        })

        const result = await getLeagues(FIRST_PAGE)

        expect(result.total).toBe(12)
        expect(
            result.data.map(l => [
                l.name,
                l.teams.map((t: { slug: string }) => t.slug),
            ])
        ).toEqual([
            ['LCK', ['t1', 'gen-g']],
            ['LEC', []],
        ])
    })

    test('no leagues found asks for no teams', async () => {
        const asked = answerByTable({
            leagues: query => (isCount(query) ? [{ total: 0 }] : []),
        })

        expect(await getLeagues({ ...FIRST_PAGE, search: 'xyz' })).toEqual({
            data: [],
            total: 0,
        })
        expect(asked.map(queriedTable)).not.toContain('team_leagues')
    })

    test('a search matches the slug exactly or the names by prefix or similarity', async () => {
        const asked = answerByTable({
            leagues: query => (isCount(query) ? [{ total: 0 }] : []),
        })

        await getLeagues({ ...FIRST_PAGE, search: ' lc ' })

        const params = whereParams(asked[0]!)

        expect(params).toEqual(expect.arrayContaining(['lc', 'lc%']))

        expect(whereParams(asked.at(-1)!)).toEqual(params)
    })
})

describe('getTeams', () => {
    test('lists teams with their leagues and the total', async () => {
        answerByTable({
            team_leagues: () => [
                { leagueName: 'LCK', leagueSlug: 'lck', teamId: 10 },
            ],
            teams: query =>
                isCount(query)
                    ? [{ total: 2 }]
                    : [
                          { id: 10, name: 'T1' },
                          { id: 20, name: 'G2' },
                      ],
        })

        const result = await getTeams(FIRST_PAGE)

        expect(result.total).toBe(2)
        expect(result.data.map(team => [team.name, team.leagues])).toEqual([
            ['T1', [{ name: 'LCK', slug: 'lck' }]],
            ['G2', []],
        ])
    })

    test('filters by league slug and search', async () => {
        const asked = answerByTable({
            teams: query => (isCount(query) ? [{ total: 0 }] : []),
        })

        await getTeams({ ...FIRST_PAGE, league: 'lck', search: 'T1' })

        expect(whereParams(asked[0]!)).toEqual(
            expect.arrayContaining(['lck', 'T1', 'T1%'])
        )
    })
})

describe('getLeagueBySlug', () => {
    const ranked = (
        playerId: number,
        rankScore: number,
        leaguePoints: number
    ) => ({
        leaguePoints,
        losses: 1,
        photo: null,
        playerId,
        rank: 'CHALLENGER I',
        rankScore,
        region: 'KR',
        role: 'MID',
        rosterName: `P${playerId}`,
        slug: `p${playerId}`,
        teamId: 10,
        teamLogo: null,
        teamName: 'T1',
        teamSlug: 't1',
        wins: 1,
    })

    test('an unknown league is not found', async () => {
        answerByTable({ leagues: () => [] })

        await expect(getLeagueBySlug('nope')).rejects.toThrow(
            new NotFoundError('League not found')
        )
        expect(database.queries).toBe(1)
    })

    test('looking an unknown league up for page meta finds nothing', async () => {
        answerByTable({ leagues: () => [] })

        expect(await findLeagueBySlug('nope')).toBeNull()
    })

    test('shows its teams and its three best players by rank, then LP', async () => {
        answerByTable({
            leagues: () => [{ id: 1, name: 'LCK', slug: 'lck' }],
            player_nationalities: () => [{ code: 'KR', playerId: 3 }],
            team_leagues: query =>
                query.path.includes('selectDistinctOn')
                    ? [
                          ranked(1, 10, 500),
                          ranked(2, 20, 100),
                          ranked(3, 10, 900),
                          ranked(4, 5, 2000),
                      ]
                    : [{ id: 10, name: 'T1' }],
        })

        const league = await getLeagueBySlug('lck')

        expect(league.teams).toEqual([{ id: 10, name: 'T1' }] as never)
        expect(league.topPlayers.map(p => p.player.id)).toEqual([2, 3, 1])
        expect(league.topPlayers[1]).toMatchObject({
            player: {
                nationalities: [{ code: 'KR' }],
                team: { id: 10, slug: 't1' },
            },
            region: { code: 'KR' },
        })
    })

    test('a league without players has no top players and asks for no nationalities', async () => {
        const asked = answerByTable({
            leagues: () => [{ id: 1 }],
            team_leagues: () => [],
        })

        expect((await getLeagueBySlug('lck')).topPlayers).toEqual([])
        expect(asked.map(queriedTable)).not.toContain('player_nationalities')
    })
})

describe('getTeamBySlug', () => {
    test('an unknown or disbanded team is not found', async () => {
        const asked = answerByTable({ teams: () => [] })

        await expect(getTeamBySlug('nope')).rejects.toThrow(
            new NotFoundError('Team not found')
        )

        expect(whereParams(asked[0]!)).toEqual(['nope', false])
    })

    test('shows each player with nationalities and their best account', async () => {
        answerByTable({
            player_nationalities: () => [{ code: 'KR', playerId: 1 }],
            players: () => [
                { id: 1, rosterName: 'Faker' },
                { id: 2, rosterName: 'Sub' },
            ],
            summoners: () => [
                {
                    leaguePoints: 1500,
                    losses: 0,
                    playerId: 1,
                    rank: 'CHALLENGER I',
                    region: 'KR',
                    wins: 1,
                },
                {
                    leaguePoints: 10,
                    losses: 0,
                    playerId: 1,
                    rank: 'MASTER I',
                    region: 'KR',
                    wins: 1,
                },
            ],
            team_leagues: () => [{ id: 1, name: 'LCK' }],
            team_social_links: () => [{ platform: 'TWITTER' }],
            teams: () => [{ id: 10, name: 'T1' }],
        })

        const team = await getTeamBySlug('t1')

        expect(team).toMatchObject({
            leagues: [{ name: 'LCK' }],
            socialLinks: [{ platform: 'TWITTER' }],
        })
        expect(team.players).toEqual([
            {
                id: 1,
                nationalities: ['KR'],
                rosterName: 'Faker',
                summoner: {
                    leaguePoints: 1500,
                    losses: 0,
                    rank: 'CHALLENGER I',
                    region: 'KR',
                    wins: 1,
                },
            },
            { id: 2, nationalities: [], rosterName: 'Sub', summoner: null },
        ] as never)
    })

    test('an empty roster asks nothing about players', async () => {
        const asked = answerByTable({
            players: () => [],
            team_leagues: () => [],
            team_social_links: () => [],
            teams: () => [{ id: 10 }],
        })

        expect((await getTeamBySlug('t1')).players).toEqual([])
        expect(asked.map(queriedTable)).not.toContain('summoners')
    })
})
