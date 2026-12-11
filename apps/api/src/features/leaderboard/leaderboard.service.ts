import type { LeaderboardLeague, LeaderboardRow } from '@prosbase/shared/player'

import {
    db,
    leagues,
    loadNationalities,
    type Nationality,
    summoners,
    teamLeagues,
} from '@prosbase/db'
import { desc, eq, inArray, isNotNull } from 'drizzle-orm'

import { type LadderFilters, ladderPage, ladderWhere } from '@/domain/ladder.ts'

export interface LeaderboardFilters extends LadderFilters {
    limit: number
    offset: number
}

interface LeaderboardResult {
    data: LeaderboardRow[]
    lastUpdated: Date | null
    total: number
}

type RankedRow = Awaited<ReturnType<typeof ladderPage>>[number]

export async function getLeaderboard(
    filters: LeaderboardFilters
): Promise<LeaderboardResult> {
    const [page, lastUpdated] = await Promise.all([
        ladderPage(ladderWhere(filters), filters),
        getProAccountsLastUpdated(),
    ])
    return {
        data: await hydrateEntries(page),
        lastUpdated,
        total: page[0]?.total ?? 0,
    }
}

async function getProAccountsLastUpdated(): Promise<Date | null> {
    const [row] = await db
        .select({ updatedAt: summoners.updatedAt })
        .from(summoners)
        .where(isNotNull(summoners.playerId))
        .orderBy(desc(summoners.updatedAt))
        .limit(1)

    return row?.updatedAt ?? null
}

async function hydrateEntries(page: RankedRow[]): Promise<LeaderboardRow[]> {
    const teamIds = page.flatMap(row =>
        row.teamId === null ? [] : [row.teamId]
    )
    const [nationalities, leaguesByTeam] = await Promise.all([
        loadNationalities(
            db,
            page.map(row => row.playerId)
        ),
        loadTeamLeagues(teamIds),
    ])
    return page.map(row => toLeaderboardRow(row, nationalities, leaguesByTeam))
}

async function loadTeamLeagues(
    teamIds: number[]
): Promise<Map<number, LeaderboardLeague[]>> {
    if (teamIds.length === 0) return new Map()
    const rows = await db
        .select({
            leagueName: leagues.name,
            leagueShortName: leagues.shortName,
            leagueSlug: leagues.slug,
            teamId: teamLeagues.teamId,
        })
        .from(teamLeagues)
        .innerJoin(leagues, eq(teamLeagues.leagueId, leagues.id))
        .where(inArray(teamLeagues.teamId, teamIds))

    return new Map(
        Array.from(
            Map.groupBy(rows, row => row.teamId),
            ([teamId, list]) => [
                teamId,
                list.map(l => ({
                    name: l.leagueName,
                    shortName: l.leagueShortName,
                    slug: l.leagueSlug,
                })),
            ]
        )
    )
}

function toLeaderboardRow(
    row: RankedRow,
    nationalities: Map<number, Nationality[]>,
    leaguesByTeam: Map<number, LeaderboardLeague[]>
): LeaderboardRow {
    return {
        leaguePoints: row.leaguePoints,
        losses: row.losses,
        peakedLp: row.peakedLp,
        peakedRank: row.peakedRank,
        player: {
            id: row.playerId,
            nationalities: nationalities.get(row.playerId) ?? [],
            photo: row.playerPhoto,
            role: row.playerRole,
            rosterName: row.rosterName,
            slug: row.playerSlug,
            team:
                row.teamId && row.teamName !== null && row.teamSlug !== null
                    ? {
                          leagues: leaguesByTeam.get(row.teamId) ?? [],
                          logo: row.teamLogo,
                          name: row.teamName,
                          slug: row.teamSlug,
                      }
                    : null,
        },
        rank: row.rank,
        region: { code: row.region },
        wins: row.wins,
    }
}
