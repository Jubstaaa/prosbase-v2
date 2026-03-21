import { db } from '@prosbase/db'
import { summoners } from '@prosbase/db'
import { players, playerNationalities } from '@prosbase/db'
import { teams, teamLeagues } from '@prosbase/db'
import { leagues } from '@prosbase/db'
import { socialMediaLinks } from '@prosbase/db'
import { eq, and, isNotNull, gte, inArray, desc, sql, count as countFn, type SQL, isNull } from 'drizzle-orm'

interface LeaderboardFilters {
    regionCodes: string[]
    roleType: string | undefined
    hasTeam: string | undefined
    leagueIds: number[]
    countryCodes: string[]
    teamId: number | undefined
    limit: number
    offset: number
}

export async function getLeaderboard(filters: any) {
    const limit = Number(filters.limit) || 50
    const offset = Number(filters.offset) || 0

    const conditions: SQL[] = [
        isNotNull(summoners.playerId)
    ]

    if (filters.region && filters.region !== '') {
        conditions.push(eq(summoners.region, filters.region))
    }

    if (filters.role) {
        conditions.push(eq(sql`LOWER(${players.role})`, filters.role.toLowerCase()))
    }

    if (filters.hasTeam === 'true') {
        conditions.push(isNotNull(players.teamId))
    } else if (filters.hasTeam === 'false') {
        conditions.push(isNull(players.teamId))
    }

    if (filters.teamId) {
        conditions.push(eq(players.teamId, filters.teamId))
    }

    const where = and(...conditions)

    let query = db
        .selectDistinctOn([summoners.playerId], {
            rank: summoners.rank,
            leaguePoints: summoners.leaguePoints,
            wins: summoners.wins,
            losses: summoners.losses,
            peakedLp: summoners.peakedLp,
            peakedRank: summoners.peakedRank,
            region: summoners.region,
            playerId: players.id,
            rosterName: players.rosterName,
            playerSlug: players.slug,
            playerPhoto: players.photo,
            playerRole: players.role,
            teamId: teams.id,
            teamName: teams.name,
            teamLogo: teams.logo,
            teamSlug: teams.slug,
        })
        .from(summoners)
            .innerJoin(players, eq(summoners.playerId, players.id))
            .leftJoin(teams, eq(players.teamId, teams.id))
        .where(where)
        .orderBy(summoners.playerId, desc(summoners.rank), desc(summoners.leaguePoints))
        .limit(limit)
        .offset(offset)
        .$dynamic()

    if (filters.league) {
        query = query
            .innerJoin(teamLeagues, eq(teams.id, teamLeagues.teamId))
            .where(and(...conditions, eq(teamLeagues.leagueId, Number(filters.league))))
    }

    const [rows, [{ total }]] = await Promise.all([
        query,
        db
            .select({ total: countFn(sql`DISTINCT ${summoners.playerId}`) })
            .from(summoners)
            .innerJoin(players, eq(summoners.playerId, players.id))
            .where(where)
    ])

    const playerIds = rows.map((r) => r.playerId)
    const [nationalitiesData, leaguesData] = await Promise.all([
        playerIds.length > 0
            ? db
                .select({
                    playerId: playerNationalities.playerId,
                    code: playerNationalities.countryCode,
                })
                .from(playerNationalities)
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

    const natMap = new Map<number, Array<{ code: string }>>()
    for (const n of nationalitiesData) {
        const arr = natMap.get(n.playerId) ?? []
        arr.push({ code: n.code })
        natMap.set(n.playerId, arr)
    }

    const leagueMap = new Map<number, Array<{ name: string | null; logo: string | null; slug: string }>>()
    for (const l of leaguesData) {
        const arr = leagueMap.get(l.teamId) ?? []
        arr.push({ name: l.leagueName, logo: l.logo, slug: l.leagueSlug ?? '' })
        leagueMap.set(l.teamId, arr)
    }

    const data = rows.map((row) => ({
        rank: row.rank,
        leaguePoints: row.leaguePoints,
        wins: row.wins,
        losses: row.losses,
        peakedLp: row.peakedLp,
        peakedRank: row.peakedRank,
        region: { code: row.region },
        player: {
            id: row.playerId,
            rosterName: row.rosterName,
            slug: row.playerSlug,
            photo: row.playerPhoto,
            role: row.playerRole,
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

    return { data, total: Number(total) }
}
