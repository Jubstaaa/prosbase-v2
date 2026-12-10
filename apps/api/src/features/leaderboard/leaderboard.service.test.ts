import { players, teams } from '@prosbase/db'
import { beforeEach, describe, expect, test } from 'bun:test'
import { eq, isNotNull, isNull, type SQL } from 'drizzle-orm'
import { PgDialect } from 'drizzle-orm/pg-core'

import {
    answerByTable,
    cacheRedis,
    database,
    queriedTable,
    type RecordedQuery,
    redis,
    whereIncludes,
    whereParams,
} from '@/test/setup.ts'

import { getLeaderboard } from './leaderboard.service.ts'

const NO_FILTERS = {
    countryCodes: [],
    leagueIds: [],
    regionCodes: [],
    roles: [],
    teamIds: [],
    women: false,
}

const snapshotKeys = (client: typeof redis) =>
    [...client.entries.keys()].filter(key => key.startsWith('lbsnap:'))

beforeEach(() => {
    redis.entries.clear()
    cacheRedis.entries.clear()
    database.reset()
    database.query = () => Promise.resolve([])
})

describe('leaderboard snapshots', () => {
    test('are written to the evictable cache Redis only', async () => {
        await getLeaderboard({
            ...NO_FILTERS,
            limit: 50,
            offset: 0,
            regionCodes: ['KR'],
        })

        expect(snapshotKeys(cacheRedis)).toHaveLength(2)
        expect(snapshotKeys(redis)).toEqual([])
    })

    test('are reused for the next page instead of ranking again', async () => {
        const first = await getLeaderboard({
            ...NO_FILTERS,
            limit: 50,
            offset: 0,
            regionCodes: ['KR'],
        })
        database.queries = 0

        const second = await getLeaderboard({
            ...NO_FILTERS,
            limit: 50,
            offset: 50,
            regionCodes: ['KR'],
            version: first.version,
        })

        expect(second.version).toBe(first.version)

        expect(database.queries).toBe(1)
    })

    test('a pinned version whose snapshot is gone falls back to a fresh ranking', async () => {
        const result = await getLeaderboard({
            ...NO_FILTERS,
            limit: 50,
            offset: 0,
            regionCodes: ['KR'],
            version: '1',
        })

        expect(result.version).not.toBe('1')
        expect(result.data).toEqual([])
    })

    test('are not written for free-text searches', async () => {
        await getLeaderboard({
            ...NO_FILTERS,
            limit: 50,
            offset: 0,
            search: 'faker',
        })

        expect(snapshotKeys(cacheRedis)).toEqual([])
        expect(snapshotKeys(redis)).toEqual([])
    })
})

const ranked = (
    playerId: number,
    rank: string,
    leaguePoints: number,
    team: null | { id: number; name: string } = null
) => ({
    leaguePoints,
    losses: 5,
    peakedLp: null,
    peakedRank: null,
    playerId,
    playerPhoto: null,
    playerRole: 'Mid',
    playerSlug: `p${playerId}`,
    rank,
    rankScore: rank === 'CHALLENGER I' ? 30 : 28,
    region: 'KR',
    rosterName: `p${playerId}`,
    teamId: team?.id ?? null,
    teamLogo: null,
    teamName: team?.name ?? null,
    teamSlug: team ? team.name.toLowerCase() : null,
    wins: 10,
})

const isRanking = (query: RecordedQuery) =>
    query.path.includes('selectDistinctOn')

describe('leaderboard entries', () => {
    test('ranks by tier then LP, pages the list and attaches nationalities and team leagues', async () => {
        const updatedAt = new Date('2026-11-20T10:00:00Z')
        const asked = answerByTable({
            player_nationalities: () => [{ code: 'kr', playerId: 2 }],
            summoners: query =>
                isRanking(query)
                    ? [
                          ranked(1, 'MASTER I', 900),
                          ranked(2, 'CHALLENGER I', 1200, {
                              id: 7,
                              name: 'T1',
                          }),
                          ranked(3, 'MASTER I', 400),
                      ]
                    : [{ updatedAt }],
            team_leagues: () => [
                {
                    leagueName: 'LCK',
                    leagueShortName: 'LCK',
                    leagueSlug: 'lck',
                    teamId: 7,
                },
            ],
        })

        const result = await getLeaderboard({
            ...NO_FILTERS,
            limit: 2,
            offset: 0,
        })

        expect(result.total).toBe(3)
        expect(result.lastUpdated).toEqual(updatedAt)
        expect(result.data.map(row => row.player.id)).toEqual([2, 1])
        expect(result.data[0]!.player.nationalities).toEqual([{ code: 'kr' }])
        expect(result.data[0]!.player.team).toEqual({
            leagues: [{ name: 'LCK', shortName: 'LCK', slug: 'lck' }],
            logo: null,
            name: 'T1',
            slug: 't1',
        })
        expect(result.data[1]!.player).toMatchObject({
            nationalities: [],
            team: null,
        })

        expect(
            whereParams(
                asked.find(
                    query => queriedTable(query) === 'player_nationalities'
                )!
            )
        ).toEqual([2, 1])
    })

    test.each([
        [false, isNull(players.teamId)],
        [true, isNotNull(players.teamId)],
    ])(
        'hasTeam=%p ranks only the matching players',
        async (hasTeam, condition) => {
            const asked = answerByTable({ summoners: () => [] })

            await getLeaderboard({
                ...NO_FILTERS,
                hasTeam,
                limit: 50,
                offset: 0,
            })

            expect(whereIncludes(asked.find(isRanking)!, condition)).toBe(true)
        }
    )

    test('links no team that is disbanded', async () => {
        const asked = answerByTable({ summoners: () => [] })

        await getLeaderboard({ ...NO_FILTERS, limit: 50, offset: 0 })

        const join = asked
            .find(isRanking)!
            .calls.find(call => call.method === 'leftJoin')!.args[1] as SQL
        const dialect = new PgDialect()
        expect(dialect.sqlToQuery(join).sql).toContain(
            dialect.sqlToQuery(eq(teams.isDisbanded, false)).sql
        )
    })
})
