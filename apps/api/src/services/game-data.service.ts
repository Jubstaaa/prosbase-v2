import { db } from '@prosbase/db'
import {
    champions, championSkills, items, runes, perks,
    ranks, summonerRegions, countries, leagues,
    teams, teamLeagues, teamRegions, teamSocialMediaLinks,
    seasons, splits,
} from '@prosbase/db'
import { eq, asc, desc, inArray, sql } from 'drizzle-orm'

export async function getChampions() {
    return db.select().from(champions).orderBy(asc(champions.name))
}

export async function getItems() {
    return db.select().from(items).orderBy(asc(items.name))
}

export async function getRunes() {
    const runesList = await db.select().from(runes)
    const perksList = await db.select().from(perks).orderBy(asc(perks.order))

    return runesList.map((rune) => ({
        ...rune,
        perks: perksList.filter((p) => p.runeId === rune.id),
    }))
}

export async function getRanks() {
    return db.select().from(ranks).orderBy(asc(ranks.order))
}

export async function getRegions() {
    return db.select().from(summonerRegions).orderBy(asc(summonerRegions.order))
}

export async function getCountries() {
    return db.select().from(countries).orderBy(asc(countries.name))
}

export async function getLeagues() {
    return db.select().from(leagues).orderBy(asc(leagues.order))
}

export async function getTeams() {
    const teamsList = await db
        .select()
        .from(teams)
        .orderBy(asc(teams.name))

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

    const leagueMap = new Map<number, Array<{ name: string | null; logo: string | null; slug: string }>>()
    for (const l of leagueData) {
        const arr = leagueMap.get(l.teamId) ?? []
        arr.push({ name: l.leagueName, logo: l.leagueLogo, slug: l.leagueSlug ?? '' })
        leagueMap.set(l.teamId, arr)
    }

    return teamsList.map((team) => ({
        ...team,
        leagues: leagueMap.get(team.id) ?? [],
    }))
}

export async function getSeasons() {
    const seasonsList = await db.select().from(seasons).orderBy(asc(seasons.order))
    const splitsList = await db.select().from(splits).orderBy(asc(splits.order))

    return seasonsList.map((season) => ({
        ...season,
        splits: splitsList.filter((s) => s.seasonId === season.id),
    }))
}

export async function getPatches() {
    const { matchList } = await import('@prosbase/db')
    const result = await db
        .selectDistinct({ gameVersion: matchList.gameVersion })
        .from(matchList)
        .where(sql`${matchList.gameVersion} IS NOT NULL`)
        .orderBy(desc(matchList.gameVersion))

    return result.map((r) => r.gameVersion).filter(Boolean)
}
