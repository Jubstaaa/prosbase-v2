import { beforeEach, describe, expect, test } from 'bun:test'
import { isNotNull, isNull } from 'drizzle-orm'
import { players } from '@prosbase/db'
import {
    answerByTable,
    cacheRedis,
    database,
    queriedTable,
    redis,
    whereIncludes,
    whereParams,
    type RecordedQuery,
} from '../../test/setup.ts'
import { getLeaderboard } from './leaderboard.service.ts'

const NO_FILTERS = { regionCodes: [], roles: [], leagueIds: [], countryCodes: [], teamIds: [], women: false }

const snapshotKeys = (client: typeof redis) => [...client.entries.keys()].filter((key) => key.startsWith('lbsnap:'))

beforeEach(() => {
    redis.entries.clear()
    cacheRedis.entries.clear()
    database.reset()
    database.query = () => Promise.resolve([])
})

describe('leaderboard snapshots', () => {
    // Regression: per-request snapshots went to the noeviction Redis that BullMQ depends
    // on, so a crawl of the filter UI could fill it and stall every worker.
    test('are written to the evictable cache Redis only', async () => {
        await getLeaderboard({ ...NO_FILTERS, regionCodes: ['KR'], limit: 50, offset: 0 })

        expect(snapshotKeys(cacheRedis)).toHaveLength(2)
        expect(snapshotKeys(redis)).toEqual([])
    })

    test('are reused for the next page instead of ranking again', async () => {
        const first = await getLeaderboard({ ...NO_FILTERS, regionCodes: ['KR'], limit: 50, offset: 0 })
        database.queries = 0

        const second = await getLeaderboard({ ...NO_FILTERS, regionCodes: ['KR'], limit: 50, offset: 50, version: first.version })

        expect(second.version).toBe(first.version)
        // Only the freshness lookup; the ranking query did not run again.
        expect(database.queries).toBe(1)
    })

    test('a pinned version whose snapshot is gone falls back to a fresh ranking', async () => {
        const result = await getLeaderboard({ ...NO_FILTERS, regionCodes: ['KR'], limit: 50, offset: 0, version: '1' })

        expect(result.version).not.toBe('1')
        expect(result.data).toEqual([])
    })

    // Every distinct search string would otherwise mint its own pair of keys.
    test('are not written for free-text searches', async () => {
        await getLeaderboard({ ...NO_FILTERS, search: 'faker', limit: 50, offset: 0 })

        expect(snapshotKeys(cacheRedis)).toEqual([])
        expect(snapshotKeys(redis)).toEqual([])
    })
})

const ranked = (playerId: number, rank: string, leaguePoints: number, team: { id: number; name: string } | null = null) => ({
    rank,
    leaguePoints,
    wins: 10,
    losses: 5,
    peakedLp: null,
    peakedRank: null,
    region: 'KR',
    playerId,
    rosterName: `p${playerId}`,
    playerSlug: `p${playerId}`,
    playerPhoto: null,
    playerRole: 'Mid',
    teamId: team?.id ?? null,
    teamName: team?.name ?? null,
    teamLogo: null,
    teamSlug: team ? team.name.toLowerCase() : null,
    rankScore: rank === 'CHALLENGER I' ? 30 : 28,
})

const isRanking = (query: RecordedQuery) => query.path.includes('selectDistinctOn')

describe('leaderboard entries', () => {
    test('ranks by tier then LP, pages the list and attaches nationalities and team leagues', async () => {
        const updatedAt = new Date('2026-11-20T10:00:00Z')
        const asked = answerByTable({
            summoners: (query) =>
                isRanking(query)
                    ? [ranked(1, 'MASTER I', 900), ranked(2, 'CHALLENGER I', 1200, { id: 7, name: 'T1' }), ranked(3, 'MASTER I', 400)]
                    : [{ updatedAt }],
            player_nationalities: () => [{ playerId: 2, code: 'kr' }],
            team_leagues: () => [{ teamId: 7, leagueName: 'LCK', leagueShortName: 'LCK', leagueSlug: 'lck' }],
        })

        const result = await getLeaderboard({ ...NO_FILTERS, limit: 2, offset: 0 })

        expect(result.total).toBe(3)
        expect(result.lastUpdated).toEqual(updatedAt)
        expect(result.data.map((row) => row.player.id)).toEqual([2, 1])
        expect(result.data[0]!.player.nationalities).toEqual([{ code: 'kr' }])
        expect(result.data[0]!.player.team).toEqual({
            name: 'T1',
            logo: null,
            slug: 't1',
            leagues: [{ name: 'LCK', shortName: 'LCK', slug: 'lck' }],
        })
        expect(result.data[1]!.player).toMatchObject({ nationalities: [], team: null })
        // Only the page is hydrated.
        expect(whereParams(asked.find((query) => queriedTable(query) === 'player_nationalities')!)).toEqual([2, 1])
    })

    test.each([
        [false, isNull(players.teamId)],
        [true, isNotNull(players.teamId)],
    ])('hasTeam=%p ranks only the matching players', async (hasTeam, condition) => {
        const asked = answerByTable({ summoners: () => [] })

        await getLeaderboard({ ...NO_FILTERS, hasTeam, limit: 50, offset: 0 })

        expect(whereIncludes(asked.find(isRanking)!, condition)).toBe(true)
    })
})
