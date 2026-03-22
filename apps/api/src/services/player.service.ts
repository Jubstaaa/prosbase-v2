import { db } from '@prosbase/db'
import {
    players, playerNationalities,
    teams, leagues, teamLeagues,
    summoners,
    socialMediaLinks,
} from '@prosbase/db'
import { eq, and, count, sql } from 'drizzle-orm'

export async function getPlayerBySlug(slug: string) {
    const player = await db.query.players.findFirst({
        where: eq(players.slug, slug),
        with: {
            team: true,
            nationalities: true,
            socialMediaLinks: true,
        },
    })

    if (!player) return null

    const summonerList = await db
        .select({
            id: summoners.id,
            gameName: summoners.gameName,
            tagLine: summoners.tagLine,
            region: summoners.region,
            rank: summoners.rank,
            leaguePoints: summoners.leaguePoints,
            wins: summoners.wins,
            losses: summoners.losses,
            profileIcon: summoners.profileIcon,
        })
        .from(summoners)
        .where(eq(summoners.playerId, player.id))

    const leagueData = player.teamId
        ? await db
            .select({
                id: leagues.id,
                name: leagues.name,
                logo: leagues.logo,
                slug: leagues.slug,
            })
            .from(teamLeagues)
            .innerJoin(leagues, eq(teamLeagues.leagueId, leagues.id))
            .where(eq(teamLeagues.teamId, player.teamId))
        : []

    return {
        ...player,
        leagues: leagueData,
        summoners: summonerList.map(s => ({
            ...s,
            region: { code: s.region, name: s.region },
        })),
    }
}

export async function getPlayers(filters: any) {
    const limit = Number(filters.limit) || 20
    const offset = Number(filters.offset) || 0

    const conditions = []

    if (filters.role) {
        conditions.push(eq(sql`LOWER(${players.role})`, filters.role.toLowerCase()))
    }
    if (filters.search) {
        conditions.push(sql`${players.rosterName} ILIKE ${'%' + filters.search + '%'}`)
    }

    const where = conditions.length > 0 ? and(...conditions) : undefined

    const data = await db.query.players.findMany({
        where,
        limit,
        offset,
        with: {
            team: true,
            nationalities: true,
        },
    })

    const [{ total }] = await db.select({ total: count() }).from(players).where(where)

    return { data, total: Number(total) }
}

export async function getPlayerRecords(slug: string) {
    const player = await db.query.players.findFirst({
        where: eq(players.slug, slug),
    })
    if (!player) return null
    return []
}
