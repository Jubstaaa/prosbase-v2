import { db } from '@prosbase/db'
import {
    leagues, teams, teamLeagues,
    players, playerNationalities,
    teamSocialLinks,
    matchList,
    seasons,
    splits,
} from '@prosbase/db'
import { SUMMONER_REGIONS, RANKS } from '@prosbase/types'
import { eq, and, asc, desc, inArray, sql, count, ilike } from 'drizzle-orm'

export async function getRanks() {
    return RANKS.map((r, i) => ({ id: r, name: r, order: i + 1 }))
}

export async function getRegions() {
    return SUMMONER_REGIONS
}

export async function getCountries() {
    const formatter = typeof Intl !== 'undefined'
        ? new Intl.DisplayNames(['en'], { type: 'region' })
        : null

    const rows = await db
        .selectDistinct({
            code: playerNationalities.countryCode,
        })
        .from(playerNationalities)
        .orderBy(asc(playerNationalities.countryCode))

    return rows.map((row) => ({
        code: row.code,
        name: formatter?.of(row.code.toUpperCase()) ?? row.code.toUpperCase(),
    }))
}

export async function getLeagues(filters: any) {
    const limit = Number(filters.limit) || 50
    const offset = Number(filters.offset) || 0

    const conditions: any[] = [eq(leagues.isOfficial, true)]
    if (filters.search) {
        conditions.push(sql`(${leagues.name} ILIKE ${'%' + filters.search + '%'} OR ${leagues.shortName} ILIKE ${'%' + filters.search + '%'})`)
    }
    const where = and(...conditions)

    const levelOrder = sql`CASE ${leagues.level} WHEN 'Primary' THEN 1 WHEN 'Secondary' THEN 2 ELSE 3 END`
    const teamCount = sql`(SELECT COUNT(*) FROM team_leagues WHERE team_leagues.league_id = ${leagues.id})`
    const leaguesList = await db.select().from(leagues).where(where).orderBy(levelOrder, desc(teamCount)).limit(limit).offset(offset)

    const leagueIds = leaguesList.map(l => l.id)
    const teamData = leagueIds.length > 0
        ? await db
            .select({
                leagueId: teamLeagues.leagueId,
                teamId: teams.id,
                teamName: teams.name,
                teamLogo: teams.logo,
                teamSlug: teams.slug,
            })
            .from(teamLeagues)
            .innerJoin(teams, eq(teamLeagues.teamId, teams.id))
            .where(and(inArray(teamLeagues.leagueId, leagueIds), eq(teams.isDisbanded, false), eq(teams.isRenamed, false)))
        : []

    const teamMap = new Map<number, any[]>()
    for (const t of teamData) {
        const arr = teamMap.get(t.leagueId) ?? []
        arr.push({ id: t.teamId, name: t.teamName, logo: t.teamLogo, slug: t.teamSlug })
        teamMap.set(t.leagueId, arr)
    }

    const data = leaguesList.map(l => ({
        ...l,
        teams: teamMap.get(l.id) ?? [],
    }))

    const [{ total }] = await db.select({ total: count() }).from(leagues).where(where)

    return { data, total: Number(total) }
}

export async function getTeams(filters: any) {
    const limit = Number(filters.limit) || 50
    const offset = Number(filters.offset) || 0

    const conditions = [eq(teams.isDisbanded, false), eq(teams.isRenamed, false)]
    if (filters.search) {
        conditions.push(sql`${teams.name} ILIKE ${'%' + filters.search + '%'}`)
    }
    const where = and(...conditions)

    const teamsList = await db
        .select()
        .from(teams)
        .where(where)
        .orderBy(
            desc(teams.hasOrganization),
            sql`(SELECT MIN(CASE ${leagues.level} WHEN 'Primary' THEN 1 WHEN 'Secondary' THEN 2 ELSE 3 END) FROM ${teamLeagues} INNER JOIN ${leagues} ON ${teamLeagues.leagueId} = ${leagues.id} WHERE ${teamLeagues.teamId} = ${teams.id}) ASC NULLS LAST`,
            asc(teams.name),
        )
        .limit(limit)
        .offset(offset)

    const teamIds = teamsList.map((t) => t.id)
    const leagueData = teamIds.length > 0
        ? await db
            .select({
                teamId: teamLeagues.teamId,
                leagueName: leagues.name,
                leagueSlug: leagues.slug,
            })
            .from(teamLeagues)
            .innerJoin(leagues, eq(teamLeagues.leagueId, leagues.id))
            .where(inArray(teamLeagues.teamId, teamIds))
        : []

    const leagueMap = new Map<number, any[]>()
    for (const l of leagueData) {
        const arr = leagueMap.get(l.teamId) ?? []
        arr.push({ name: l.leagueName, slug: l.leagueSlug })
        leagueMap.set(l.teamId, arr)
    }

    const data = teamsList.map((team) => ({
        ...team,
        leagues: leagueMap.get(team.id) ?? [],
    }))

    const [{ total }] = await db.select({ total: count() }).from(teams).where(where)

    return { data, total: Number(total) }
}

export async function getCountriesPaginated(filters: any) {
    const limit = Number(filters.limit) || 50
    const offset = Number(filters.offset) || 0
    const formatter = typeof Intl !== 'undefined'
        ? new Intl.DisplayNames(['en'], { type: 'region' })
        : null

    const rows = await db
        .selectDistinct({
            code: playerNationalities.countryCode,
        })
        .from(playerNationalities)
        .orderBy(asc(playerNationalities.countryCode))

    const mapped = rows
        .map((row) => ({
            code: row.code,
            name: formatter?.of(row.code.toUpperCase()) ?? row.code.toUpperCase(),
        }))
        .filter((row) => {
            if (!filters.search) return true
            const q = String(filters.search).toLowerCase()
            return row.code.toLowerCase().includes(q) || row.name.toLowerCase().includes(q)
        })

    return {
        data: mapped.slice(offset, offset + limit),
        total: mapped.length,
    }
}

export async function getLeagueBySlug(slug: string) {
    const league = await db
        .select()
        .from(leagues)
        .where(eq(leagues.slug, slug))
        .limit(1)

    if (league.length === 0) return null

    const leagueTeams = await db
        .select({
            id: teams.id,
            name: teams.name,
            shortName: teams.shortName,
            slug: teams.slug,
            logo: teams.logo,
            regionCode: teams.regionCode,
        })
        .from(teamLeagues)
        .innerJoin(teams, eq(teamLeagues.teamId, teams.id))
        .where(and(eq(teamLeagues.leagueId, league[0].id), eq(teams.isDisbanded, false)))
        .orderBy(asc(teams.name))

    return {
        ...league[0],
        teams: leagueTeams,
    }
}

export async function getTeamBySlug(slug: string) {
    const team = await db
        .select()
        .from(teams)
        .where(and(eq(teams.slug, slug), eq(teams.isDisbanded, false)))
        .limit(1)

    if (team.length === 0) return null

    const teamPlayers = await db
        .select({
            id: players.id,
            rosterName: players.rosterName,
            realName: players.realName,
            slug: players.slug,
            role: players.role,
            photo: players.photo,
        })
        .from(players)
        .where(eq(players.teamId, team[0].id))

    const playerIds = teamPlayers.map(p => p.id)
    const nationalities = playerIds.length > 0
        ? await db
            .select()
            .from(playerNationalities)
            .where(inArray(playerNationalities.playerId, playerIds))
        : []

    const natMap = new Map<number, string[]>()
    for (const n of nationalities) {
        const arr = natMap.get(n.playerId) ?? []
        arr.push(n.countryCode)
        natMap.set(n.playerId, arr)
    }

    const teamLeagueData = await db
        .select({
            id: leagues.id,
            name: leagues.name,
            shortName: leagues.shortName,
            slug: leagues.slug,
        })
        .from(teamLeagues)
        .innerJoin(leagues, eq(teamLeagues.leagueId, leagues.id))
        .where(eq(teamLeagues.teamId, team[0].id))

    const socialLinks = await db
        .select()
        .from(teamSocialLinks)
        .where(eq(teamSocialLinks.teamId, team[0].id))

    return {
        ...team[0],
        players: teamPlayers.map(p => ({
            ...p,
            nationalities: natMap.get(p.id) ?? [],
        })),
        leagues: teamLeagueData,
        socialLinks,
    }
}

export async function getSeasons() {
    return db.query.seasons.findMany({
        with: {
            splits: {
                with: {
                    regionWindows: true,
                },
                orderBy: [asc(splits.order)],
            },
        },
        orderBy: [asc(seasons.order)],
    })
}

export async function getPatches() {
    const result = await db
        .selectDistinct({ gameVersion: matchList.gameVersion })
        .from(matchList)
        .where(sql`${matchList.gameVersion} IS NOT NULL`)
        .orderBy(desc(matchList.gameVersion))

    return result.map((r) => r.gameVersion).filter(Boolean)
}
