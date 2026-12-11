import { beforeEach, describe, expect, test } from 'bun:test'

import {
    answerByTable,
    argumentOf,
    database,
    ladderRows,
    ladderStatement,
    queriedTable,
    type RecordedQuery,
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

beforeEach(() => {
    database.reset()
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

const isLadder = (query: RecordedQuery) => queriedTable(query) === 'best'

describe('leaderboard entries', () => {
    test('shows the page the database ranked, with its total, nationalities and team leagues', async () => {
        const updatedAt = new Date('2026-11-20T10:00:00Z')
        const asked = answerByTable({
            best: () =>
                ladderRows([
                    ranked(2, 'CHALLENGER I', 1200, { id: 7, name: 'T1' }),
                    ranked(1, 'MASTER I', 900),
                ]).map(row => ({
                    ...row,
                    ranked: { ...row.ranked, total: 3 },
                })),
            player_nationalities: () => [{ code: 'kr', playerId: 2 }],
            summoners: () => [{ updatedAt }],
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
            offset: 4,
        })

        const ladder = asked.find(isLadder)!
        expect(argumentOf(ladder, 'limit')).toBe(2)
        expect(argumentOf(ladder, 'offset')).toBe(4)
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

    test('ranks with the filters of the request', async () => {
        const asked = answerByTable({ best: () => [], summoners: () => [] })

        await getLeaderboard({
            ...NO_FILTERS,
            limit: 50,
            offset: 0,
            regionCodes: ['KR'],
        })

        expect(ladderStatement(asked.find(isLadder)!).params).toContain('KR')
    })

    test('an empty page has no total and asks for no nationalities', async () => {
        const asked = answerByTable({ best: () => [], summoners: () => [] })

        const result = await getLeaderboard({
            ...NO_FILTERS,
            limit: 50,
            offset: 0,
        })

        expect(result).toMatchObject({ data: [], total: 0 })
        expect(asked.map(queriedTable)).not.toContain('player_nationalities')
    })
})
