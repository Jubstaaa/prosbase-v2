import { db, summoners } from '@prosbase/db'
import { eq, isNull, desc, count as countFn, and, ilike, or, sql } from 'drizzle-orm'
import { summonerFilter } from '../lib/search-filters.ts'

export async function getGhostPlayers(page = 1, limit = 50, filters: { search?: string, region?: string } = {}) {
    const offset = (Math.max(1, page) - 1) * limit

    const conditions = [isNull(summoners.playerId)]
    
    if (filters.search) {
        conditions.push(or(
            summonerFilter(filters.search),
            ilike(summoners.tagLine, `%${filters.search}%`),
        )!)
    }

    if (filters.region) {
        conditions.push(eq(summoners.region, filters.region.toUpperCase()))
    }

    const where = and(...conditions)

    const [rows, [counted]] = await Promise.all([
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
            .orderBy(
                desc(sql`CASE
                    WHEN ${summoners.rank} LIKE 'CHALLENGER%' THEN 9
                    WHEN ${summoners.rank} LIKE 'GRANDMASTER%' THEN 8
                    WHEN ${summoners.rank} LIKE 'MASTER%' THEN 7
                    WHEN ${summoners.rank} LIKE 'DIAMOND%' THEN 6
                    WHEN ${summoners.rank} LIKE 'EMERALD%' THEN 5
                    WHEN ${summoners.rank} LIKE 'PLATINUM%' THEN 4
                    WHEN ${summoners.rank} LIKE 'GOLD%' THEN 3
                    WHEN ${summoners.rank} LIKE 'SILVER%' THEN 2
                    WHEN ${summoners.rank} LIKE 'BRONZE%' THEN 1
                    WHEN ${summoners.rank} LIKE 'IRON%' THEN 0
                    ELSE -1
                END`),
                desc(summoners.leaguePoints),
            )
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

    // Selecting the column (rather than max()) is what returns a Date instead of a
    // string, and it rides the summoners(updated_at) index.
    const [freshest] = await db
        .select({ updatedAt: summoners.updatedAt })
        .from(summoners)
        .where(isNull(summoners.playerId))
        .orderBy(desc(summoners.updatedAt))
        .limit(1)

    return { data, total: Number(counted?.total ?? 0), lastUpdated: freshest?.updatedAt ?? null }
}
