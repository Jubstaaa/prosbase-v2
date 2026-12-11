import {
    db,
    ladderScore,
    playerNationalities,
    players,
    summoners,
    teamLeagues,
    teams,
} from '@prosbase/db'
import {
    and,
    type Column,
    desc,
    eq,
    inArray,
    isNotNull,
    isNull,
    sql,
    type SQL,
} from 'drizzle-orm'
import { QueryBuilder } from 'drizzle-orm/pg-core'

import { playerFilter } from '@/lib/sql/search-filters.ts'

export const summonerRankScore = ladderScore(summoners.rank)

export interface LadderFilters {
    countryCodes?: string[]
    hasTeam?: boolean | undefined
    leagueIds?: number[]
    regionCodes?: string[]
    roles?: string[]
    search?: string | undefined
    teamIds?: number[]
    women?: boolean
}

const queryBuilder = new QueryBuilder()

export async function ladderPage(
    where: SQL | undefined,
    { limit, offset }: { limit: number; offset: number }
) {
    const { best, ranked } = rankedLadder(where)
    const rows = await db
        .with(best, ranked)
        .select()
        .from(best)
        .innerJoin(ranked, eq(best.playerId, ranked.playerId))
        .orderBy(ranked.placement)
        .limit(limit)
        .offset(offset)

    return rows.map(row => ({
        ...row.best,
        placement: row.ranked.placement,
        total: row.ranked.total,
    }))
}

export async function ladderPlacement(
    where: SQL | undefined,
    playerId: number
): Promise<null | number> {
    const { best, ranked } = rankedLadder(where)
    const [row] = await db
        .with(best, ranked)
        .select({ placement: ranked.placement })
        .from(ranked)
        .where(eq(ranked.playerId, playerId))

    return row?.placement ?? null
}

export function ladderWhere(filters: LadderFilters): SQL | undefined {
    const conditions: SQL[] = [
        isNotNull(summoners.playerId),
        isNull(players.deathdate),
    ]

    if (filters.search) conditions.push(playerFilter(filters.search))
    if (filters.regionCodes?.length)
        conditions.push(inArray(summoners.region, filters.regionCodes))
    if (filters.roles?.length) {
        conditions.push(
            inArray(
                sql`LOWER(${players.role})`,
                filters.roles.map(role => role.toLowerCase())
            )
        )
    }
    if (filters.hasTeam !== undefined) {
        conditions.push(
            filters.hasTeam ? isNotNull(players.teamId) : isNull(players.teamId)
        )
    }
    if (filters.teamIds?.length)
        conditions.push(inArray(players.teamId, filters.teamIds))
    if (filters.countryCodes?.length) {
        conditions.push(
            inArray(
                players.id,
                queryBuilder
                    .select({ playerId: playerNationalities.playerId })
                    .from(playerNationalities)
                    .where(
                        inArray(
                            playerNationalities.countryCode,
                            filters.countryCodes
                        )
                    )
            )
        )
    }
    if (filters.leagueIds?.length) {
        conditions.push(
            inArray(
                players.teamId,
                queryBuilder
                    .select({ teamId: teamLeagues.teamId })
                    .from(teamLeagues)
                    .where(inArray(teamLeagues.leagueId, filters.leagueIds))
            )
        )
    }
    if (filters.women) conditions.push(eq(players.womenLeague, true))

    return and(...conditions)
}

export function rankedLadder(where: SQL | undefined) {
    const best = queryBuilder.$with('best').as(
        queryBuilder
            .selectDistinctOn([summoners.playerId], {
                leaguePoints: summoners.leaguePoints,
                losses: summoners.losses,
                peakedLp: summoners.peakedLp,
                peakedRank: summoners.peakedRank,
                playerId: aliased<number>(players.id, 'player_id'),
                playerPhoto: players.photo,
                playerRole: players.role,
                playerSlug: aliased<string>(players.slug, 'player_slug'),
                rank: summoners.rank,
                rankScore: summonerRankScore.as('rank_score'),
                region: summoners.region,
                rosterName: players.rosterName,
                teamId: aliased<null | number>(teams.id, 'active_team_id'),
                teamLogo: teams.logo,
                teamName: teams.name,
                teamSlug: aliased<null | string>(teams.slug, 'team_slug'),
                wins: summoners.wins,
            })
            .from(summoners)
            .innerJoin(players, eq(summoners.playerId, players.id))
            .leftJoin(
                teams,
                and(eq(players.teamId, teams.id), eq(teams.isDisbanded, false))
            )
            .where(where)
            .orderBy(
                summoners.playerId,
                desc(summonerRankScore),
                desc(summoners.leaguePoints)
            )
    )

    const ranked = queryBuilder.$with('ranked').as(
        queryBuilder
            .select({
                placement:
                    sql<number>`row_number() over (order by ${best.rankScore} desc, coalesce(${best.leaguePoints}, 0) desc, ${best.playerId})`
                        .mapWith(Number)
                        .as('placement'),
                playerId: sql<number>`${best.playerId}`.as('ranked_player_id'),
                total: sql<number>`count(*) over ()`
                    .mapWith(Number)
                    .as('total'),
            })
            .from(best)
    )

    return { best, ranked }
}

function aliased<T>(column: Column, alias: string) {
    return sql<T>`${column}`.as(alias)
}
