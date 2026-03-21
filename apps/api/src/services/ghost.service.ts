import { db, summoners } from '@prosbase/db'
import { eq, isNull, desc, count as countFn, and, ilike, or, sql } from 'drizzle-orm'

export async function getGhostPlayers(page = 1, limit = 50, filters: { search?: string, region?: string } = {}) {
    const offset = (Math.max(1, page) - 1) * limit

    const conditions = [isNull(summoners.playerId)]
    
    if (filters.search) {
        conditions.push(or(
            ilike(summoners.gameName, `%${filters.search}%`),
            ilike(summoners.tagLine, `%${filters.search}%`)
        )!)
    }

    if (filters.region) {
        conditions.push(eq(summoners.region, filters.region.toUpperCase()))
    }

    const where = and(...conditions)

    const [rows, [{ total }]] = await Promise.all([
        db
            .select({
                id: summoners.id,
                gameName: summoners.gameName,
                tagLine: summoners.tagLine,
                rank: summoners.rank,
                leaguePoints: summoners.leaguePoints,
                wins: summoners.wins,
                losses: summoners.losses,
                profileIcon: summoners.profileIcon,
                summonerLevel: summoners.summonerLevel,
                region: summoners.region,
            })
            .from(summoners)
            .where(where)
            .orderBy(desc(summoners.rank), desc(summoners.leaguePoints)) // Simple order for now
            .limit(limit)
            .offset(offset),
        db
            .select({ total: countFn() })
            .from(summoners)
            .where(where),
    ])

    const data = rows.map((row) => ({
        id: row.id,
        gameName: row.gameName,
        tagLine: row.tagLine,
        rank: row.rank,
        leaguePoints: row.leaguePoints,
        wins: row.wins,
        losses: row.losses,
        profileIcon: row.profileIcon,
        summonerLevel: row.summonerLevel,
        region: {
            code: row.region,
            name: row.region,
        },
    }))

    return { data, total: Number(total) }
}
