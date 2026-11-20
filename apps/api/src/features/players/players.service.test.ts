import { afterAll, beforeAll, beforeEach, describe, expect, jest, test } from 'bun:test'
import { SHARED_REDIS_KEYS } from '@prosbase/types'
import { NotFoundError } from '../../lib/errors.ts'
import { answerByTable, database, queriedTable, redis, renderedWhere } from '../../test/setup.ts'
import { getPlayers } from './list.service.ts'
import { getPlayerOverviewBySlug } from './overview.service.ts'
import { getPlayerPentakillsBySlug, playerHasPentakills } from './pentakills.service.ts'
import { getPlayerBySlug, findPlayerMetaBySlug } from './profile.service.ts'
import { getPlayerRecords } from './records.service.ts'
import { getPlayerStatsBySlug } from './stats.service.ts'

const FAKER = { id: 1, slug: 'faker', rosterName: 'Faker', realName: 'Lee Sang-hyeok', role: 'MID', teamId: 10, deathdate: null }

// The placement list is shared between requests for a minute, so every test starts later
// than the last one's cached copy can live. The cache reads performance.now(), which only
// Bun's fake timers move.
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
    // Old links use other casings (/player/FAKER), and deceased players are hidden.
    test('matches the slug in any casing and only among visible players', async () => {
        const asked = answerByTable({ players: () => [] })

        expect(await findPlayerMetaBySlug('FAKER')).toBeNull()

        const where = renderedWhere(asked[0]!)!
        expect(where.sql).toContain('lower(p.slug) = lower(')
        expect(where.sql).toContain('"players"."deathdate" is null')
        expect(where.params).toContain('FAKER')
    })

    test('the SEO lookup answers in one query', async () => {
        const row = { slug: 'faker', rosterName: 'Faker', realName: null, teamName: 'T1', role: 'MID', photo: null, hasSummoners: true }
        answerByTable({ players: () => [row] })

        expect(await findPlayerMetaBySlug('faker')).toEqual(row)
        expect(database.queries).toBe(1)
    })
})

describe('getPlayerBySlug', () => {
    test('an unknown player is not found and costs no further queries', async () => {
        answerByTable({ players: () => undefined })

        await expect(getPlayerBySlug('nobody')).rejects.toThrow(new NotFoundError('Player not found'))
        expect(database.queries).toBe(1)
    })

    test('builds the profile with accounts, leagues and the live stream', async () => {
        answerByTable({
            players: () => ({ ...FAKER, team: { id: 10, name: 'T1' }, nationalities: [{ countryCode: 'KR' }], socialLinks: [] }),
            summoners: () => [{ id: 'puuid', gameName: 'Hide on bush', tagLine: 'KR1', region: 'KR', rank: 'CHALLENGER I' }],
            team_leagues: () => [{ id: 1, name: 'LCK', slug: 'lck' }],
        })
        const stream = { username: 'faker', player: { slug: 'faker' } }
        redis.entries.set(SHARED_REDIS_KEYS.liveStreams, JSON.stringify([{ username: 'other', player: { slug: 'other' } }, stream]))

        const profile = await getPlayerBySlug('faker')

        expect(profile).toMatchObject({
            id: 1,
            nationalities: [{ code: 'KR' }],
            leagues: [{ name: 'LCK' }],
            summoners: [{ id: 'puuid', region: { code: 'KR', name: 'KR' } }],
            stream,
        })
    })

    test('a free agent has no leagues and is not live', async () => {
        const asked = answerByTable({
            players: () => ({ ...FAKER, teamId: null, team: null, nationalities: [], socialLinks: [] }),
            summoners: () => [],
        })

        const profile = await getPlayerBySlug('faker')

        expect(profile).toMatchObject({ leagues: [], summoners: [], stream: null })
        expect(asked.map(queriedTable)).not.toContain('team_leagues')
    })
})

describe('getPlayerOverviewBySlug', () => {
    const account = (id: string, overrides: object = {}) => ({
        id,
        gameName: id,
        tagLine: 'KR1',
        region: 'KR',
        profileIcon: 1,
        rank: 'CHALLENGER I',
        leaguePoints: 1000,
        wins: 0,
        losses: 0,
        peakedRank: null,
        peakedLp: null,
        createdAt: new Date('2026-01-01'),
        updatedAt: new Date('2026-01-01'),
        ...overrides,
    })
    const ranked = (playerId: number, rankScore: number, role = 'MID', region = 'KR') => ({
        playerId,
        role,
        region,
        rankScore,
        leaguePoints: 0,
    })
    const peak = (summonerId: string, splitId: number | null, seasonId: number | null, rank: string) => ({
        summonerId,
        splitId,
        region: 'KR',
        rank,
        leaguePoints: 100,
        regionPosition: null,
        seasonId,
        seasonName: seasonId ? `Season ${seasonId}` : null,
        seasonOrder: seasonId,
        splitName: splitId ? `Split ${splitId}` : null,
        splitOrder: splitId,
    })

    function overviewAnswers(overrides: Parameters<typeof answerByTable>[0] = {}) {
        return answerByTable({
            players: () => ({ ...FAKER, nationalities: [{ countryCode: 'KR' }] }),
            summoners: (query) =>
                query.path.includes('selectDistinctOn')
                    ? // Placement rows: Faker is 2nd overall, 1st among mids.
                      [ranked(2, 900, 'TOP'), ranked(1, 800), ranked(3, 700)]
                    : [
                          account('main', { wins: 30, losses: 10, updatedAt: new Date('2026-01-02') }),
                          account('smurf', { wins: 3, losses: 7, updatedAt: new Date('2026-01-05') }),
                      ],
            player_nationalities: () => [
                { playerId: 1, code: 'KR' },
                { playerId: 3, code: 'KR' },
            ],
            splits: () => ({ id: 7, seasonId: 2 }),
            peak_history: () => [
                peak('main', 3, 1, 'CHALLENGER I'),
                peak('main', null, null, 'GRANDMASTER I'),
                peak('smurf', 5, 2, 'MASTER I'),
            ],
            ...overrides,
        })
    }

    test('an unknown player is not found', async () => {
        answerByTable({ players: () => undefined })

        await expect(getPlayerOverviewBySlug('nobody')).rejects.toThrow(new NotFoundError('Player not found'))
    })

    test('summarises every account, with the best one as the current rank', async () => {
        overviewAnswers()

        const overview = await getPlayerOverviewBySlug('faker')

        expect(overview!.summary).toMatchObject({
            selectedAccountId: 'main',
            currentRank: { rank: 'CHALLENGER I', leaguePoints: 1000 },
            totalWins: 33,
            totalLosses: 17,
            totalGames: 50,
            winRate: 66,
            lastUpdated: new Date('2026-01-05'),
        })
        expect(overview!.accounts.map((a) => [a.id, a.role, a.countryCode])).toEqual([
            ['main', 'mid', 'KR'],
            ['smurf', 'mid', 'KR'],
        ])
    })

    test('places the player overall, by role and by country', async () => {
        overviewAnswers()

        const overview = await getPlayerOverviewBySlug('faker')

        expect(overview!.placementsByAccount.main!.global).toEqual({ label: 'GB', overall: 2, role: 1, country: 1, roleCountry: 1 })
        expect(overview!.placementsByAccount.main!.region).toMatchObject({ label: 'KR', overall: 2 })
    })

    // The best row overall is the all-time peak; the season peak is the best row from the
    // current season or the split still running.
    test('picks the season and all-time peaks', async () => {
        overviewAnswers()

        const overview = await getPlayerOverviewBySlug('faker')

        expect(overview!.summary.allTimePeak).toMatchObject({ rank: 'CHALLENGER I', split: 'Season 1 Split 3' })
        expect(overview!.summary.seasonPeak).toMatchObject({ rank: 'GRANDMASTER I', split: null })
        expect(overview!.peakSummaryByAccount.smurf).toMatchObject({
            seasonPeak: { rank: 'MASTER I', split: 'Season 2 Split 5' },
            allTimePeak: { rank: 'MASTER I' },
        })
    })

    test('a player without accounts has an empty summary', async () => {
        overviewAnswers({ summoners: () => [], peak_history: () => [] })

        const overview = await getPlayerOverviewBySlug('faker')

        expect(overview!.accounts).toEqual([])
        expect(overview!.summary).toMatchObject({
            selectedAccountId: null,
            currentRank: { rank: null, leaguePoints: 0 },
            totalGames: 0,
            winRate: 0,
            lastUpdated: null,
            seasonPeak: { rank: null, split: null },
        })
    })

    test('reuses the ranked placement list for a minute', async () => {
        const asked = overviewAnswers()
        const placementQueries = () => asked.filter((query) => query.path.includes('selectDistinctOn')).length

        await getPlayerOverviewBySlug('faker')
        // Global plus one region.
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

        await Promise.all([getPlayerOverviewBySlug('faker'), getPlayerOverviewBySlug('faker')])

        // Global plus one region, once.
        expect(asked.filter((query) => query.path.includes('selectDistinctOn')).length).toBe(2)
    })

    test('a failed placement load is not kept for the next request', async () => {
        let failing = true
        const asked = overviewAnswers({
            summoners: (query) => {
                if (!query.path.includes('selectDistinctOn')) return [account('main')]
                if (failing) throw new Error('statement timeout')
                return [ranked(1, 800)]
            },
        })

        await expect(getPlayerOverviewBySlug('faker')).rejects.toThrow('statement timeout')
        failing = false
        const overview = await getPlayerOverviewBySlug('faker')

        expect(overview!.placementsByAccount.main!.global.overall).toBe(1)
        expect(asked.filter((query) => query.path.includes('selectDistinctOn')).length).toBe(4)
    })
})

describe('getPlayerStatsBySlug', () => {
    const game = (overrides: object) => ({
        champion: 'Azir',
        kills: 0,
        deaths: 0,
        assists: 0,
        cs: 0,
        visionScore: 0,
        gold: 0,
        damageToChampions: 0,
        teamKills: 0,
        teamGold: 0,
        gameLengthMin: 0,
        win: false,
        overviewPage: 'LCK/2026 Season/Spring',
        tournament: 'LCK 2026 Spring',
        playedAt: new Date('2026-03-01'),
        ...overrides,
    })

    test('an unknown player is not found', async () => {
        answerByTable({ players: () => undefined })

        await expect(getPlayerStatsBySlug('nobody')).rejects.toThrow(new NotFoundError('Player not found'))
    })

    test('a player with no pro games has no career yet', async () => {
        answerByTable({ players: () => ({ id: 1 }), scoreboard_players: () => [] })

        expect(await getPlayerStatsBySlug('faker')).toEqual({ playerId: 1, slug: 'faker', career: null, tournaments: [] })
    })

    test('averages the career and each tournament, newest tournament first', async () => {
        answerByTable({
            players: () => ({ id: 1 }),
            scoreboard_players: () => [
                game({ kills: 4, deaths: 2, assists: 6, cs: 300, gameLengthMin: 30, teamKills: 20, win: true }),
                game({ champion: 'Ryze', kills: 2, deaths: 0, assists: 2, cs: 200, gameLengthMin: 20, teamKills: 10 }),
                game({
                    kills: 6,
                    deaths: 4,
                    assists: 0,
                    overviewPage: 'Worlds 2025',
                    tournament: 'Worlds 2025',
                    playedAt: new Date('2025-10-01'),
                }),
            ],
        })

        const stats = (await getPlayerStatsBySlug('faker'))!

        expect(stats.career!.overall).toMatchObject({ games: 3, wins: 1, losses: 2, kills: 4, kda: 20 / 6 })
        expect(stats.career!.champions.map((c) => [c.champion, c.games])).toEqual([
            ['Azir', 2],
            ['Ryze', 1],
        ])
        expect(stats.tournaments.map((t) => [t.tournament, t.year, t.overall.games])).toEqual([
            ['LCK 2026 Spring', 2026, 2],
            ['Worlds 2025', 2025, 1],
        ])
        const spring = stats.tournaments[0]!.overall
        expect(spring.csPerMin).toBe(10)
        expect(spring.killParticipation).toBe(14 / 30)
    })

    test('a deathless record has a KDA of kills plus assists, not infinity', async () => {
        answerByTable({ players: () => ({ id: 1 }), scoreboard_players: () => [game({ kills: 3, assists: 4 })] })

        expect((await getPlayerStatsBySlug('faker'))!.career!.overall.kda).toBe(7)
    })
})

describe('pentakills', () => {
    test('an unknown player has no pentakill list and no pentakills', async () => {
        answerByTable({ players: () => undefined })

        await expect(getPlayerPentakillsBySlug('nobody')).rejects.toThrow(new NotFoundError('Player not found'))
        expect(await playerHasPentakills('nobody')).toBe(false)
        expect(database.queries).toBe(2)
    })

    test('lists the videos with their count', async () => {
        const video = { id: 1, championId: 84, url: 'https://youtu.be/x', createdAt: new Date('2026-01-01'), updatedAt: null }
        answerByTable({ players: () => ({ id: 1 }), player_pentakill_videos: () => [video] })

        expect(await getPlayerPentakillsBySlug('faker')).toEqual({ data: [video], total: 1 })
        expect(await playerHasPentakills('faker')).toBe(true)
    })

    test('a player without videos has none', async () => {
        answerByTable({ players: () => ({ id: 1 }), player_pentakill_videos: () => [] })

        expect(await playerHasPentakills('faker')).toBe(false)
    })
})

describe('getPlayers', () => {
    const row = (id: number, peakLp: number, teamId: number | null = null) => ({ id, rosterName: `P${id}`, slug: `p${id}`, teamId, peakLp })

    test('pages by peak LP with a cursor from the last row shown', async () => {
        answerByTable({
            players: () => [row(1, 900), row(2, 800), row(3, 700)],
            teams: () => [],
            player_nationalities: () => [],
        })

        const page = await getPlayers({ limit: 2 })

        expect(page.data.map((p) => p.id)).toEqual([1, 2])
        expect(page.meta).toEqual({ limit: 2, hasNextPage: true, nextCursor: '800_2' })
    })

    test('the last page has no cursor', async () => {
        answerByTable({ players: () => [row(1, 900)], teams: () => [], player_nationalities: () => [] })

        expect((await getPlayers({ limit: 2 })).meta).toEqual({ limit: 2, hasNextPage: false, nextCursor: null })
    })

    test('continues after the cursor, ties broken by id', async () => {
        const asked = answerByTable({ players: () => [] })

        await getPlayers({ cursor: '800_2' })

        const where = renderedWhere(asked[0]!)!
        expect(where.sql).toContain('"players"."peak_lp" < $')
        expect(where.params).toEqual(expect.arrayContaining([800, 2]))
    })

    test('an empty page asks nothing more', async () => {
        answerByTable({ players: () => [] })

        expect(await getPlayers({ search: 'zzzz' })).toEqual({ data: [], meta: { limit: 20, hasNextPage: false, nextCursor: null } })
        expect(database.queries).toBe(1)
    })

    test('attaches each player’s team and nationalities', async () => {
        answerByTable({
            players: () => [row(1, 900, 10), row(2, 800)],
            teams: () => [{ id: 10, name: 'T1' }],
            player_nationalities: () => [
                { playerId: 1, countryCode: 'KR' },
                { playerId: 2, countryCode: 'VN' },
                { playerId: 2, countryCode: 'US' },
            ],
        })

        const page = await getPlayers({})

        expect(page.data.map((p) => [p.team?.name ?? null, p.nationalities])).toEqual([
            ['T1', [{ code: 'KR' }]],
            [null, [{ code: 'VN' }, { code: 'US' }]],
        ])
    })

    // Players complained that short names ("ham", "iu") found nothing. They must reach the
    // database as substring matches on the names, with no minimum length and no trigram cut-off,
    // which drops short strings.
    test.each(['iu', 'ham', 'IU'])('a short search %p matches names as a substring', async (search) => {
        const asked = answerByTable({ players: () => [] })

        await getPlayers({ search })

        const where = renderedWhere(asked[0]!)!
        expect(where.sql).toContain('"players"."roster_name" ilike $')
        expect(where.sql).toContain('"players"."real_name" ilike $')
        expect(where.sql).not.toContain(' % ')
        expect(where.params).toContain(`%${search}%`)
    })

    test('a search for a slug like "ham-1" finds that exact player', async () => {
        const asked = answerByTable({ players: () => [] })

        await getPlayers({ search: 'ham-1' })

        const where = renderedWhere(asked[0]!)!
        expect(where.sql).toContain('"players"."slug" = lower($')
        expect(where.params).toContain('ham-1')
    })

    test('a Riot ID search matches the name part on players', async () => {
        const asked = answerByTable({ players: () => [] })

        await getPlayers({ search: 'Hide on bush#KR1' })

        expect(renderedWhere(asked[0]!)!.params).toContain('%Hide on bush%')
    })
})

describe('getPlayerRecords', () => {
    const archived = (splitId: number | null, seasonId: number | null, seasonOrder: number | null, rank: string) => ({
        summonerId: 'main',
        splitId,
        region: 'KR',
        rank,
        leaguePoints: 0,
        regionPosition: null,
        seasonId,
        seasonName: seasonId ? `S${seasonOrder}` : null,
        seasonOrder,
        splitName: null,
        splitOrder: splitId,
    })

    test('an unknown player is not found', async () => {
        answerByTable({ players: () => undefined })

        await expect(getPlayerRecords('nobody')).rejects.toThrow(new NotFoundError('Player not found'))
    })

    test('groups archived split peaks by season, oldest season first, and leaves out the live split', async () => {
        answerByTable({
            players: () => FAKER,
            // Best first, as the query orders them.
            peak_history: () => [
                archived(null, null, null, 'CHALLENGER I'),
                archived(4, 2, 2, 'GRANDMASTER I'),
                archived(1, 1, 1, 'MASTER I'),
                archived(3, 2, 2, 'MASTER I'),
                archived(2, 1, 1, 'DIAMOND I'),
            ],
        })

        const records = (await getPlayerRecords('faker'))!

        expect(records.allTimePeak.rank).toBe('GRANDMASTER I')
        expect(records.seasons.map((s) => [s.seasonName, s.seasonPeak.rank, s.splits.map((split) => split.splitName)])).toEqual([
            ['S1', 'MASTER I', ['Split 1', 'Split 2']],
            ['S2', 'GRANDMASTER I', ['Split 3', 'Split 4']],
        ])
    })

    test('a player with no archived splits has no records', async () => {
        answerByTable({ players: () => FAKER, peak_history: () => [] })

        expect(await getPlayerRecords('faker')).toMatchObject({ seasons: [], allTimePeak: { rank: null, leaguePoints: 0 } })
    })
})
