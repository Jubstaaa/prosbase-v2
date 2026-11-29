import { SHARED_REDIS_KEYS } from '@prosbase/shared/redis-keys'
import {
    afterAll,
    beforeAll,
    beforeEach,
    describe,
    expect,
    jest,
    test,
} from 'bun:test'

import { NotFoundError } from '../../lib/errors.ts'
import {
    answerByTable,
    database,
    queriedTable,
    redis,
    whereParams,
} from '../../test/setup.ts'
import { getPlayers } from './list.service.ts'
import { getPlayerOverviewBySlug } from './overview.service.ts'
import {
    getPlayerPentakillsBySlug,
    playerHasPentakills,
} from './pentakills.service.ts'
import { findPlayerMetaBySlug, getPlayerBySlug } from './profile.service.ts'
import { getPlayerRecords } from './records.service.ts'
import { getPlayerStatsBySlug } from './stats.service.ts'

const PLAYER_LIST = { limit: 20, women: false }

const FAKER = {
    deathdate: null,
    id: 1,
    realName: 'Lee Sang-hyeok',
    role: 'MID',
    rosterName: 'Faker',
    slug: 'faker',
    teamId: 10,
}

beforeAll(() => {
    jest.useFakeTimers()
    jest.setSystemTime(Date.UTC(2026, 0, 1))
})
beforeEach(() => {
    jest.advanceTimersByTime(3_600_000)
    database.reset()
    redis.entries.clear()
})
afterAll(() => {
    jest.useRealTimers()
})

describe('slug resolution', () => {
    test('asks for the slug as typed and is null when no visible player has it', async () => {
        const asked = answerByTable({ players: () => [] })

        expect(await findPlayerMetaBySlug('FAKER')).toBeNull()
        expect(whereParams(asked[0]!)).toEqual(['FAKER', 'FAKER'])
    })

    test('the SEO lookup answers in one query', async () => {
        const row = {
            hasSummoners: true,
            photo: null,
            realName: null,
            role: 'MID',
            rosterName: 'Faker',
            slug: 'faker',
            teamName: 'T1',
        }
        answerByTable({ players: () => [row] })

        expect(await findPlayerMetaBySlug('faker')).toEqual(row)
        expect(database.queries).toBe(1)
    })
})

describe('getPlayerBySlug', () => {
    test('an unknown player is not found and costs no further queries', async () => {
        answerByTable({ players: () => undefined })

        await expect(getPlayerBySlug('nobody')).rejects.toThrow(
            new NotFoundError('Player not found')
        )
        expect(database.queries).toBe(1)
    })

    test('builds the profile with accounts, leagues and the live stream', async () => {
        answerByTable({
            players: () => ({
                ...FAKER,
                nationalities: [{ countryCode: 'KR' }],
                socialLinks: [],
                team: { id: 10, name: 'T1' },
            }),
            summoners: () => [
                {
                    gameName: 'Hide on bush',
                    id: 'puuid',
                    rank: 'CHALLENGER I',
                    region: 'KR',
                    tagLine: 'KR1',
                },
            ],
            team_leagues: () => [{ id: 1, name: 'LCK', slug: 'lck' }],
        })
        const liveStream = (slug: string) => ({
            player: {
                nationalities: [],
                photo: null,
                role: 'mid',
                rosterName: slug,
                slug,
            },
            username: slug,
            viewerCount: 100,
        })
        const stream = liveStream('faker')
        redis.entries.set(
            SHARED_REDIS_KEYS.liveStreams,
            JSON.stringify([liveStream('other'), stream])
        )

        const profile = await getPlayerBySlug('faker')

        expect(profile).toMatchObject({
            id: 1,
            leagues: [{ name: 'LCK' }],
            nationalities: [{ code: 'KR' }],
            stream,
            summoners: [{ id: 'puuid', region: { code: 'KR', name: 'KR' } }],
        })
    })

    test('a free agent has no leagues and is not live', async () => {
        const asked = answerByTable({
            players: () => ({
                ...FAKER,
                nationalities: [],
                socialLinks: [],
                team: null,
                teamId: null,
            }),
            summoners: () => [],
        })

        const profile = await getPlayerBySlug('faker')

        expect(profile).toMatchObject({
            leagues: [],
            stream: null,
            summoners: [],
        })
        expect(asked.map(queriedTable)).not.toContain('team_leagues')
    })
})

describe('getPlayerOverviewBySlug', () => {
    const account = (id: string, overrides: object = {}) => ({
        createdAt: new Date('2026-01-01'),
        gameName: id,
        id,
        leaguePoints: 1000,
        losses: 0,
        peakedLp: null,
        peakedRank: null,
        profileIcon: 1,
        rank: 'CHALLENGER I',
        region: 'KR',
        tagLine: 'KR1',
        updatedAt: new Date('2026-01-01'),
        wins: 0,
        ...overrides,
    })
    const ranked = (
        playerId: number,
        rankScore: number,
        role = 'MID',
        region = 'KR'
    ) => ({
        leaguePoints: 0,
        playerId,
        rankScore,
        region,
        role,
    })
    const peak = (
        puuid: string,
        splitId: null | number,
        seasonId: null | number,
        rank: string
    ) => ({
        leaguePoints: 100,
        puuid,
        rank,
        region: 'KR',
        regionPosition: null,
        seasonId,
        seasonName: seasonId ? `Season ${seasonId}` : null,
        seasonOrder: seasonId,
        splitId,
        splitName: splitId ? `Split ${splitId}` : null,
        splitOrder: splitId,
    })

    function overviewAnswers(
        overrides: Parameters<typeof answerByTable>[0] = {}
    ) {
        return answerByTable({
            peak_history: () => [
                peak('main', 3, 1, 'CHALLENGER I'),
                peak('main', null, null, 'GRANDMASTER I'),
                peak('smurf', 5, 2, 'MASTER I'),
            ],
            player_nationalities: () => [
                { code: 'KR', playerId: 1 },
                { code: 'KR', playerId: 3 },
            ],
            players: () => ({
                ...FAKER,
                nationalities: [{ countryCode: 'KR' }],
            }),
            splits: () => ({ id: 7, seasonId: 2 }),
            summoners: query =>
                query.path.includes('selectDistinctOn')
                    ? [ranked(2, 900, 'TOP'), ranked(1, 800), ranked(3, 700)]
                    : [
                          account('main', {
                              losses: 10,
                              updatedAt: new Date('2026-01-02'),
                              wins: 30,
                          }),
                          account('smurf', {
                              losses: 7,
                              updatedAt: new Date('2026-01-05'),
                              wins: 3,
                          }),
                      ],
            ...overrides,
        })
    }

    test('an unknown player is not found', async () => {
        answerByTable({ players: () => undefined })

        await expect(getPlayerOverviewBySlug('nobody')).rejects.toThrow(
            new NotFoundError('Player not found')
        )
    })

    test('summarises every account, with the best one as the current rank', async () => {
        overviewAnswers()

        const overview = await getPlayerOverviewBySlug('faker')

        expect(overview.summary).toMatchObject({
            currentRank: { leaguePoints: 1000, rank: 'CHALLENGER I' },
            lastUpdated: new Date('2026-01-05'),
            selectedAccountId: 'main',
            totalGames: 50,
            totalLosses: 17,
            totalWins: 33,
            winRate: 66,
        })
        expect(
            overview.accounts.map(a => [a.id, a.role, a.countryCode])
        ).toEqual([
            ['main', 'mid', 'KR'],
            ['smurf', 'mid', 'KR'],
        ])
    })

    test('places the player overall, by role and by country', async () => {
        overviewAnswers()

        const overview = await getPlayerOverviewBySlug('faker')

        expect(overview.placementsByAccount.main!.global).toEqual({
            country: 1,
            label: 'GB',
            overall: 2,
            role: 1,
            roleCountry: 1,
        })
        expect(overview.placementsByAccount.main!.region).toMatchObject({
            label: 'KR',
            overall: 2,
        })
    })

    test('picks the season and all-time peaks', async () => {
        overviewAnswers()

        const overview = await getPlayerOverviewBySlug('faker')

        expect(overview.summary.allTimePeak).toMatchObject({
            rank: 'CHALLENGER I',
            split: 'Season 1 Split 3',
        })
        expect(overview.summary.seasonPeak).toMatchObject({
            rank: 'GRANDMASTER I',
            split: null,
        })
        expect(overview.peakSummaryByAccount.smurf).toMatchObject({
            allTimePeak: { rank: 'MASTER I' },
            seasonPeak: { rank: 'MASTER I', split: 'Season 2 Split 5' },
        })
    })

    test('a player without accounts has an empty summary', async () => {
        overviewAnswers({ peak_history: () => [], summoners: () => [] })

        const overview = await getPlayerOverviewBySlug('faker')

        expect(overview.accounts).toEqual([])
        expect(overview.summary).toMatchObject({
            currentRank: { leaguePoints: 0, rank: null },
            lastUpdated: null,
            seasonPeak: { rank: null, split: null },
            selectedAccountId: null,
            totalGames: 0,
            winRate: 0,
        })
    })

    test('reuses the ranked placement list for a minute', async () => {
        const asked = overviewAnswers()
        const placementQueries = () =>
            asked.filter(query => query.path.includes('selectDistinctOn'))
                .length

        await getPlayerOverviewBySlug('faker')

        expect(placementQueries()).toBe(2)

        jest.advanceTimersByTime(59_000)
        await getPlayerOverviewBySlug('faker')
        expect(placementQueries()).toBe(2)

        jest.advanceTimersByTime(2_000)
        await getPlayerOverviewBySlug('faker')
        expect(placementQueries()).toBe(4)
    })

    test('concurrent overviews share one placement load', async () => {
        const asked = overviewAnswers()

        await Promise.all([
            getPlayerOverviewBySlug('faker'),
            getPlayerOverviewBySlug('faker'),
        ])

        expect(
            asked.filter(query => query.path.includes('selectDistinctOn'))
                .length
        ).toBe(2)
    })

    test('a failed placement load is not kept for the next request', async () => {
        let failing = true
        const asked = overviewAnswers({
            summoners: query => {
                if (!query.path.includes('selectDistinctOn'))
                    return [account('main')]
                if (failing) throw new Error('statement timeout')
                return [ranked(1, 800)]
            },
        })

        await expect(getPlayerOverviewBySlug('faker')).rejects.toThrow(
            'statement timeout'
        )
        failing = false
        const overview = await getPlayerOverviewBySlug('faker')

        expect(overview.placementsByAccount.main!.global.overall).toBe(1)
        expect(
            asked.filter(query => query.path.includes('selectDistinctOn'))
                .length
        ).toBe(4)
    })
})

describe('getPlayerStatsBySlug', () => {
    const game = (overrides: object) => ({
        assists: 0,
        champion: 'Azir',
        cs: 0,
        damageToChampions: 0,
        deaths: 0,
        gameLengthMin: 0,
        gold: 0,
        kills: 0,
        overviewPage: 'LCK/2026 Season/Spring',
        playedAt: new Date('2026-03-01'),
        teamGold: 0,
        teamKills: 0,
        tournament: 'LCK 2026 Spring',
        visionScore: 0,
        win: false,
        ...overrides,
    })

    test('an unknown player is not found', async () => {
        answerByTable({ players: () => undefined })

        await expect(getPlayerStatsBySlug('nobody')).rejects.toThrow(
            new NotFoundError('Player not found')
        )
    })

    test('a player with no pro games has no career yet', async () => {
        answerByTable({
            players: () => ({ id: 1 }),
            scoreboard_players: () => [],
        })

        expect(await getPlayerStatsBySlug('faker')).toEqual({
            career: null,
            playerId: 1,
            slug: 'faker',
            tournaments: [],
        })
    })

    test('averages the career and each tournament, newest tournament first', async () => {
        answerByTable({
            players: () => ({ id: 1 }),
            scoreboard_players: () => [
                game({
                    assists: 6,
                    cs: 300,
                    deaths: 2,
                    gameLengthMin: 30,
                    kills: 4,
                    teamKills: 20,
                    win: true,
                }),
                game({
                    assists: 2,
                    champion: 'Ryze',
                    cs: 200,
                    deaths: 0,
                    gameLengthMin: 20,
                    kills: 2,
                    teamKills: 10,
                }),
                game({
                    assists: 0,
                    deaths: 4,
                    kills: 6,
                    overviewPage: 'Worlds 2025',
                    playedAt: new Date('2025-10-01'),
                    tournament: 'Worlds 2025',
                }),
            ],
        })

        const stats = await getPlayerStatsBySlug('faker')

        expect(stats.career!.overall).toMatchObject({
            games: 3,
            kda: 20 / 6,
            kills: 4,
            losses: 2,
            wins: 1,
        })
        expect(stats.career!.champions.map(c => [c.champion, c.games])).toEqual(
            [
                ['Azir', 2],
                ['Ryze', 1],
            ]
        )
        expect(
            stats.tournaments.map(t => [t.tournament, t.year, t.overall.games])
        ).toEqual([
            ['LCK 2026 Spring', 2026, 2],
            ['Worlds 2025', 2025, 1],
        ])
        const spring = stats.tournaments[0]!.overall
        expect(spring.csPerMin).toBe(10)
        expect(spring.killParticipation).toBe(14 / 30)
    })

    test('a deathless record has a KDA of kills plus assists, not infinity', async () => {
        answerByTable({
            players: () => ({ id: 1 }),
            scoreboard_players: () => [game({ assists: 4, kills: 3 })],
        })

        expect((await getPlayerStatsBySlug('faker')).career!.overall.kda).toBe(
            7
        )
    })
})

describe('pentakills', () => {
    test('an unknown player has no pentakill list and no pentakills', async () => {
        answerByTable({ players: () => undefined })

        await expect(getPlayerPentakillsBySlug('nobody')).rejects.toThrow(
            new NotFoundError('Player not found')
        )
        expect(await playerHasPentakills('nobody')).toBe(false)
        expect(database.queries).toBe(2)
    })

    test('lists the videos with their count', async () => {
        const video = {
            championId: 84,
            createdAt: new Date('2026-01-01'),
            id: 1,
            updatedAt: null,
            url: 'https://youtu.be/x',
        }
        answerByTable({
            player_pentakill_videos: () => [video],
            players: () => ({ id: 1 }),
        })

        expect(await getPlayerPentakillsBySlug('faker')).toEqual({
            data: [video],
            total: 1,
        })
        expect(await playerHasPentakills('faker')).toBe(true)
    })

    test('a player without videos has none', async () => {
        answerByTable({
            player_pentakill_videos: () => [],
            players: () => ({ id: 1 }),
        })

        expect(await playerHasPentakills('faker')).toBe(false)
    })
})

describe('getPlayers', () => {
    const row = (id: number, peakLp: number, teamId: null | number = null) => ({
        id,
        peakLp,
        rosterName: `P${id}`,
        slug: `p${id}`,
        teamId,
    })

    test('pages by peak LP with a cursor from the last row shown', async () => {
        answerByTable({
            player_nationalities: () => [],
            players: () => [row(1, 900), row(2, 800), row(3, 700)],
            teams: () => [],
        })

        const page = await getPlayers({ ...PLAYER_LIST, limit: 2 })

        expect(page.data.map(p => p.id)).toEqual([1, 2])
        expect(page.meta).toEqual({
            hasNextPage: true,
            limit: 2,
            nextCursor: '800_2',
        })
    })

    test('the last page has no cursor', async () => {
        answerByTable({
            player_nationalities: () => [],
            players: () => [row(1, 900)],
            teams: () => [],
        })

        expect((await getPlayers({ ...PLAYER_LIST, limit: 2 })).meta).toEqual({
            hasNextPage: false,
            limit: 2,
            nextCursor: null,
        })
    })

    test('continues after the cursor, ties broken by id', async () => {
        const asked = answerByTable({ players: () => [] })

        await getPlayers({ ...PLAYER_LIST, cursor: '800_2' })

        expect(whereParams(asked[0]!)).toEqual([800, 800, 2])
    })

    test('an empty page asks nothing more', async () => {
        answerByTable({ players: () => [] })

        expect(await getPlayers({ ...PLAYER_LIST, search: 'zzzz' })).toEqual({
            data: [],
            meta: { hasNextPage: false, limit: 20, nextCursor: null },
        })
        expect(database.queries).toBe(1)
    })

    test('attaches each player’s team and nationalities', async () => {
        answerByTable({
            player_nationalities: () => [
                { code: 'KR', playerId: 1 },
                { code: 'VN', playerId: 2 },
                { code: 'US', playerId: 2 },
            ],
            players: () => [row(1, 900, 10), row(2, 800)],
            teams: () => [{ id: 10, name: 'T1' }],
        })

        const page = await getPlayers(PLAYER_LIST)

        expect(
            page.data.map(p => [p.team?.name ?? null, p.nationalities])
        ).toEqual([
            ['T1', [{ code: 'KR' }]],
            [null, [{ code: 'VN' }, { code: 'US' }]],
        ])
    })

    test.each(['iu', 'ham', 'IU', 'ham-1'])(
        'a search %p is asked for as typed and as a prefix',
        async search => {
            const asked = answerByTable({ players: () => [] })

            await getPlayers({ ...PLAYER_LIST, search })

            expect(whereParams(asked[0]!)).toEqual(
                expect.arrayContaining([search, `${search}%`])
            )
        }
    )

    test('a Riot ID search asks for the name part on players and the full ID on accounts', async () => {
        const asked = answerByTable({ players: () => [] })

        await getPlayers({ ...PLAYER_LIST, search: 'Hide on bush#KR1' })

        expect(whereParams(asked[0]!)).toEqual(
            expect.arrayContaining(['Hide on bush', 'Hide on bush%', 'KR1%'])
        )
    })
})

describe('getPlayerRecords', () => {
    const archived = (
        splitId: null | number,
        seasonId: null | number,
        seasonOrder: null | number,
        rank: string
    ) => ({
        leaguePoints: 0,
        puuid: 'main',
        rank,
        region: 'KR',
        regionPosition: null,
        seasonId,
        seasonName: seasonId ? `S${seasonOrder}` : null,
        seasonOrder,
        splitId,
        splitName: null,
        splitOrder: splitId,
    })

    test('an unknown player is not found', async () => {
        answerByTable({ players: () => undefined })

        await expect(getPlayerRecords('nobody')).rejects.toThrow(
            new NotFoundError('Player not found')
        )
    })

    test('groups archived split peaks by season, oldest season first, and leaves out the live split', async () => {
        answerByTable({
            peak_history: () => [
                archived(null, null, null, 'CHALLENGER I'),
                archived(4, 2, 2, 'GRANDMASTER I'),
                archived(1, 1, 1, 'MASTER I'),
                archived(3, 2, 2, 'MASTER I'),
                archived(2, 1, 1, 'DIAMOND I'),
            ],
            players: () => FAKER,
        })

        const records = await getPlayerRecords('faker')

        expect(records.allTimePeak.rank).toBe('GRANDMASTER I')
        expect(
            records.seasons.map(s => [
                s.seasonName,
                s.seasonPeak.rank,
                s.splits.map(split => split.splitName),
            ])
        ).toEqual([
            ['S1', 'MASTER I', ['Split 1', 'Split 2']],
            ['S2', 'GRANDMASTER I', ['Split 3', 'Split 4']],
        ])
    })

    test('a player with no archived splits has no records', async () => {
        answerByTable({ peak_history: () => [], players: () => FAKER })

        expect(await getPlayerRecords('faker')).toMatchObject({
            allTimePeak: { leaguePoints: 0, rank: null },
            seasons: [],
        })
    })
})
