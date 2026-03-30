import { db } from '@prosbase/db'
import { summoners } from '@prosbase/db'
import { players, playerNationalities } from '@prosbase/db'
import { teams, teamLeagues } from '@prosbase/db'
import { leagues } from '@prosbase/db'

import { eq, and, isNotNull, inArray, desc, sql, count as countFn, type SQL, isNull, ilike } from 'drizzle-orm'

export async function getLeaderboard(filters: any) {
    const limit = Number(filters.limit) || 50
    const offset = Number(filters.offset) || 0

    const conditions: SQL[] = [
        isNotNull(summoners.playerId),
        isNull(players.deathdate),
        eq(players.isRetired, false),
    ]

    if (filters.search) {
        conditions.push(ilike(players.rosterName, `%${filters.search}%`))
    }

    if (filters.regionCodes?.length) {
        conditions.push(inArray(summoners.region, filters.regionCodes))
    }

    if (filters.roles?.length) {
        conditions.push(inArray(sql`LOWER(${players.role})`, filters.roles.map((role: string) => role.toLowerCase())))
    }

    if (filters.hasTeam === 'true') {
        conditions.push(isNotNull(players.teamId))
    } else if (filters.hasTeam === 'false') {
        conditions.push(isNull(players.teamId))
    }

    if (filters.teamIds?.length) {
        conditions.push(inArray(players.teamId, filters.teamIds))
    }

    if (filters.countryCodes?.length) {
        conditions.push(inArray(players.id, db.select({ playerId: playerNationalities.playerId }).from(playerNationalities).where(inArray(playerNationalities.countryCode, filters.countryCodes))))
    }

    if (filters.leagueIds?.length) {
        conditions.push(inArray(players.teamId, db.select({ teamId: teamLeagues.teamId }).from(teamLeagues).where(inArray(teamLeagues.leagueId, filters.leagueIds))))
    }

    const where = and(...conditions)

    const rankScore = sql<number>`CASE
        WHEN ${summoners.rank} LIKE 'CHALLENGER%' THEN 30
        WHEN ${summoners.rank} LIKE 'GRANDMASTER%' THEN 29
        WHEN ${summoners.rank} LIKE 'MASTER%' THEN 28
        WHEN ${summoners.rank} LIKE 'DIAMOND I' THEN 27
        WHEN ${summoners.rank} LIKE 'DIAMOND II' THEN 26
        WHEN ${summoners.rank} LIKE 'DIAMOND III' THEN 25
        WHEN ${summoners.rank} LIKE 'DIAMOND IV' THEN 24
        WHEN ${summoners.rank} LIKE 'EMERALD I' THEN 23
        WHEN ${summoners.rank} LIKE 'EMERALD II' THEN 22
        WHEN ${summoners.rank} LIKE 'EMERALD III' THEN 21
        WHEN ${summoners.rank} LIKE 'EMERALD IV' THEN 20
        ELSE 0
    END`

    const rows = await db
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
            rankScore,
        })
        .from(summoners)
        .innerJoin(players, eq(summoners.playerId, players.id))
        .leftJoin(teams, eq(players.teamId, teams.id))
        .where(where)
        .orderBy(summoners.playerId, desc(rankScore), desc(summoners.leaguePoints))

    rows.sort((a, b) => {
        if (b.rankScore !== a.rankScore) return b.rankScore - a.rankScore
        return (b.leaguePoints ?? 0) - (a.leaguePoints ?? 0)
    })

    const total = rows.length
    const paged = rows.slice(offset, offset + limit)

    const playerIds = paged.map((r) => r.playerId)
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
        (() => {
            const teamIds = paged.filter((r) => r.teamId !== null).map((r) => r.teamId!)
            if (teamIds.length === 0) return Promise.resolve([])
            return db
                .select({
                    teamId: teamLeagues.teamId,
                    leagueName: leagues.name,
                    leagueSlug: leagues.slug,
                })
                .from(teamLeagues)
                .innerJoin(leagues, eq(teamLeagues.leagueId, leagues.id))
                .where(inArray(teamLeagues.teamId, teamIds))
        })(),
    ])

    const natMap = new Map<number, Array<{ code: string }>>()
    for (const n of nationalitiesData) {
        const arr = natMap.get(n.playerId) ?? []
        arr.push({ code: n.code })
        natMap.set(n.playerId, arr)
    }

    const leagueMap = new Map<number, Array<{ name: string | null; slug: string }>>()
    for (const l of leaguesData) {
        const arr = leagueMap.get(l.teamId) ?? []
        arr.push({ name: l.leagueName, slug: l.leagueSlug ?? '' })
        leagueMap.set(l.teamId, arr)
    }

    const data = paged.map((row) => ({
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

    return { data, total }
}
