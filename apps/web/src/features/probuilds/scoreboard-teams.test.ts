import { describe, expect, test } from 'bun:test'

import type { ApiResult } from '@/lib/api.ts'

import { buildScoreboardTeams } from './scoreboard-teams.ts'

type Detail = ApiResult<'probuildDetail'>

function detail(): Detail {
    return {
        gameDurationMinutes: 30,
        gameDurationSeconds: 15,
        gameVersion: '15.1.1',
        matchId: 'EUW1_1',
        teams: [
            {
                objectives: {
                    ban1: 11,
                    ban2: 0,
                    ban3: null,
                    ban4: 12,
                    ban5: -1,
                    baronKills: 1,
                    dragonKills: 2,
                    inhibitorKills: 3,
                    riftHeraldKills: 1,
                    teamId: 100,
                    towerKills: 7,
                    voidMonsterKills: 4,
                    win: true,
                },
                players: [
                    {
                        assists: 4,
                        championId: 22,
                        deaths: 2,
                        gameName: 'Pro',
                        item0: 1,
                        item1: 0,
                        item6: 3340,
                        kills: 9,
                        playerSlug: 'pro',
                        roleBoundItem: null,
                        rosterName: 'Pro',
                        summoner1Id: 4,
                        summoner2Id: 14,
                        teamPosition: 'MIDDLE',
                        totalAllyJungleMinionsKilled: 5,
                        totalEnemyJungleMinionsKilled: 6,
                        totalMinionsKilled: 200,
                    },
                    { gameName: null, rosterName: null },
                ],
                teamId: 100,
                win: true,
            },
        ],
    } as unknown as Detail
}

describe('buildScoreboardTeams', () => {
    test('returns no teams without data', () => {
        expect(buildScoreboardTeams(undefined)).toEqual([])
    })

    test('keeps only positive bans and the match duration in seconds', () => {
        const [team] = buildScoreboardTeams(detail())
        expect(team?.bans).toEqual([{ championId: 11 }, { championId: 12 }])
        expect(team?.durationSeconds).toBe(30 * 60 + 15)
    })

    test('maps a pro player with totals and loadout', () => {
        const [team] = buildScoreboardTeams(detail())
        const [pro, ghost] = team?.players ?? []
        expect(pro).toMatchObject({
            championId: 22,
            cs: 211,
            gameName: 'Pro',
            isGhost: false,
            kda: { assists: 4, deaths: 2, kills: 9 },
            pro: { name: 'Pro', role: 'MIDDLE', slug: 'pro' },
            spell1Id: 4,
            spell2Id: 14,
            wardItem: 3340,
        })
        expect(ghost).toMatchObject({
            gameName: '',
            isGhost: true,
            pro: undefined,
        })
    })

    test('copies the team objectives', () => {
        const [team] = buildScoreboardTeams(detail())
        expect(team?.objectives).toEqual({
            baronKills: 1,
            dragonKills: 2,
            inhibitorKills: 3,
            riftHeraldKills: 1,
            towerKills: 7,
            voidMonsterKills: 4,
        })
        expect(team?.win).toBe(true)
    })
})
