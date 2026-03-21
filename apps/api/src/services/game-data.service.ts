import { db } from '@prosbase/db'
import {
    leagues, teams, teamLeagues,
    matchList
} from '@prosbase/db'
import { SUMMONER_REGIONS, RANKS } from '@prosbase/types'
import { eq, asc, desc, inArray, sql, count } from 'drizzle-orm'

export async function getRanks() {
    return RANKS.map((r, i) => ({ id: r, name: r, order: i + 1 }))
}

export async function getRegions() {
    return SUMMONER_REGIONS
}

export async function getCountries() {
    return [] 
}

export async function getLeagues(filters: any) {
    const limit = Number(filters.limit) || 20
    const offset = (Number(filters.page || 1) - 1) * limit

    const leaguesList = await db.select().from(leagues).orderBy(asc(leagues.name)).limit(limit).offset(offset)
    
    const leagueIds = leaguesList.map(l => l.id)
    const teamData = leagueIds.length > 0 
        ? await db
            .select({
                leagueId: teamLeagues.leagueId,
                teamId: teams.id,
                teamName: teams.name,
                teamLogo: teams.logo,
                teamSlug: teams.slug
            })
            .from(teamLeagues)
            .innerJoin(teams, eq(teamLeagues.teamId, teams.id))
            .where(inArray(teamLeagues.leagueId, leagueIds))
        : []

    const teamMap = new Map<string, any[]>()
    for (const t of teamData) {
        const arr = teamMap.get(t.leagueId) ?? []
        arr.push({ id: t.teamId, name: t.teamName, logo: t.teamLogo, slug: t.teamSlug })
        teamMap.set(t.leagueId, arr)
    }

    const data = leaguesList.map(l => ({
        ...l,
        teams: teamMap.get(l.id) ?? []
    }))

    const [{ total }] = await db.select({ total: count() }).from(leagues)

    return { data, meta: { total: Number(total), page: Number(filters.page || 1), hasNextPage: data.length === limit } }
}

export async function getTeams(filters: any) {
    const limit = Number(filters.limit) || 20
    const offset = (Number(filters.page || 1) - 1) * limit

    const teamsList = await db
        .select()
        .from(teams)
        .orderBy(asc(teams.name))
        .limit(limit)
        .offset(offset)

    const teamIds = teamsList.map((t) => t.id)
    const leagueData = teamIds.length > 0
        ? await db
            .select({
                teamId: teamLeagues.teamId,
                leagueName: leagues.name,
                leagueLogo: leagues.logo,
                leagueSlug: leagues.slug,
            })
            .from(teamLeagues)
            .innerJoin(leagues, eq(teamLeagues.leagueId, leagues.id))
            .where(inArray(teamLeagues.teamId, teamIds))
        : []

    const leagueMap = new Map<number, any[]>()
    for (const l of leagueData) {
        const arr = leagueMap.get(l.teamId) ?? []
        arr.push({ name: l.leagueName, logo: l.leagueLogo, slug: l.leagueSlug })
        leagueMap.set(l.teamId, arr)
    }

    const data = teamsList.map((team) => ({
        ...team,
        leagues: leagueMap.get(team.id) ?? [],
    }))

    const [{ total }] = await db.select({ total: count() }).from(teams)

    return { data, meta: { total: Number(total), page: Number(filters.page || 1), hasNextPage: data.length === limit } }
}

export async function getSeasons() {
    return [{ id: 1, name: 'Season 2025', splits: [{ id: 1, name: 'Split 1' }] }]
}

export async function getPatches() {
    const result = await db
        .selectDistinct({ gameVersion: matchList.gameVersion })
        .from(matchList)
        .where(sql`${matchList.gameVersion} IS NOT NULL`)
        .orderBy(desc(matchList.gameVersion))

    return result.map((r) => r.gameVersion).filter(Boolean)
}
