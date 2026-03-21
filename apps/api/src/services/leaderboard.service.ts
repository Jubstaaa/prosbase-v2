import { db } from '@prosbase/db'
import { summoners, summonerArchives } from '@prosbase/db'
import { players, playerNationalities, socialMediaLinks } from '@prosbase/db'
import { teams, teamLeagues } from '@prosbase/db'
import { leagues } from '@prosbase/db'
import { countries } from '@prosbase/db'
import { summonerRegions } from '@prosbase/db'
import { ranks } from '@prosbase/db'
import { splits } from '@prosbase/db'
import { eq, and, isNotNull, gte, inArray, desc, sql, type SQL } from 'drizzle-orm'

interface LeaderboardFilters {
    regionIds: number[]
    roleType: string | undefined
    hasTeam: string | undefined
    leagueIds: number[]
    countryIds: number[]
    teamId: number | undefined
    limit: number
    offset: number
}

export async function getLeaderboard(filters: LeaderboardFilters) {
    const conditions: SQL[] = [
        isNotNull(summoners.playerId),
        gte(ranks.order, 29),
    ]

    if (filters.regionIds.length > 0) {
        conditions.push(inArray(summoners.summonerRegionId, filters.regionIds))
    }

    if (filters.roleType) {
        conditions.push(eq(players.roleType, filters.roleType))
    }

    if (filters.hasTeam === 'true') {
        conditions.push(isNotNull(players.teamId))
    } else if (filters.hasTeam === 'false') {
        conditions.push(sql`${players.teamId} IS NULL`)
    }

    if (filters.teamId) {
        conditions.push(eq(players.teamId, filters.teamId))
    }

    let query = db
        .selectDistinctOn([summoners.playerId], {
            rank: summoners.rank,
            leaguePoints: summoners.leaguePoints,
            wins: summoners.wins,
            losses: summoners.losses,
            peakedLp: summoners.peakedLp,
            peakedRank: summoners.peakedRank,
            rankOrder: ranks.order,
            regionCode: summonerRegions.code,
            playerId: players.id,
            rosterName: players.rosterName,
            playerSlug: players.slug,
            playerPhoto: players.photo,
            playerRole: players.role,
            playerRoleType: players.roleType,
            countryCode: countries.code,
            teamId: teams.id,
            teamName: teams.name,
            teamLogo: teams.logo,
            teamSlug: teams.slug,
        })
        .from(summoners)
        .innerJoin(players, eq(summoners.playerId, players.id))
        .innerJoin(ranks, eq(summoners.rank, ranks.id))
        .innerJoin(summonerRegions, eq(summoners.summonerRegionId, summonerRegions.id))
        .leftJoin(teams, eq(players.teamId, teams.id))
        .leftJoin(countries, eq(players.countryOfBirthId, countries.id))
        .where(and(...conditions))
        .orderBy(summoners.playerId, desc(ranks.order), desc(summoners.leaguePoints))
        .limit(filters.limit)
        .offset(filters.offset)
        .$dynamic()

    if (filters.leagueIds.length > 0) {
        query = query
            .innerJoin(teamLeagues, eq(teams.id, teamLeagues.teamId))
            .where(and(...conditions, inArray(teamLeagues.leagueId, filters.leagueIds)))
    }

    if (filters.countryIds.length > 0) {
        query = query
            .innerJoin(playerNationalities, eq(players.id, playerNationalities.playerId))
            .where(and(...conditions, inArray(playerNationalities.countryId, filters.countryIds)))
    }

    const rows = await query

    const playerIds = rows.map((r) => r.playerId)
    const [nationalitiesData, leaguesData] = await Promise.all([
        playerIds.length > 0
            ? db
                .select({
                    playerId: playerNationalities.playerId,
                    code: countries.code,
                    name: countries.name,
                })
                .from(playerNationalities)
                .innerJoin(countries, eq(playerNationalities.countryId, countries.id))
                .where(inArray(playerNationalities.playerId, playerIds))
            : [],
        playerIds.length > 0
            ? db
                .select({
                    teamId: teamLeagues.teamId,
                    leagueName: leagues.name,
                    leagueLogo: leagues.logo,
                    leagueSlug: leagues.slug,
                })
                .from(teamLeagues)
                .innerJoin(leagues, eq(teamLeagues.leagueId, leagues.id))
                .where(
                    inArray(
                        teamLeagues.teamId,
                        rows.filter((r) => r.teamId !== null).map((r) => r.teamId!),
                    ),
                )
            : [],
    ])

    const natMap = new Map<number, Array<{ code: string; name: string }>>()
    for (const n of nationalitiesData) {
        const arr = natMap.get(n.playerId) ?? []
        arr.push({ code: n.code, name: n.name })
        natMap.set(n.playerId, arr)
    }

    const leagueMap = new Map<number, Array<{ name: string | null; logo: string | null; slug: string }>>()
    for (const l of leaguesData) {
        const arr = leagueMap.get(l.teamId) ?? []
        arr.push({ name: l.leagueName, logo: l.leagueLogo, slug: l.leagueSlug ?? '' })
        leagueMap.set(l.teamId, arr)
    }

    return rows.map((row) => ({
        rank: row.rank,
        leaguePoints: row.leaguePoints,
        wins: row.wins,
        losses: row.losses,
        peakedLp: row.peakedLp,
        peakedRank: row.peakedRank,
        rankOrder: row.rankOrder,
        region: { code: row.regionCode },
        player: {
            id: row.playerId,
            rosterName: row.rosterName,
            slug: row.playerSlug,
            photo: row.playerPhoto,
            role: row.playerRole,
            roleType: row.playerRoleType,
            countryOfBirth: row.countryCode ? { code: row.countryCode } : null,
            nationalities: natMap.get(row.playerId) ?? [],
            team: row.teamId
                ? {
                    name: row.teamName,
                    logo: row.teamLogo,
                    slug: row.teamSlug,
                    leagues: leagueMap.get(row.teamId) ?? [],
                }
                : null,
        },
    }))
}
