import { db, summoners } from '@prosbase/db'
import {
    and,
    count as countFn,
    desc,
    eq,
    ilike,
    isNull,
    or,
    sql,
} from 'drizzle-orm'

import { prefixPattern } from '../../lib/sql/like-pattern.ts'
import { summonerFilter } from '../../lib/sql/search-filters.ts'

interface GhostListInput {
    limit: number
    offset: number
    region?: string | undefined
    search?: string | undefined
}

export async function getGhostPlayers({
    limit,
    offset,
    region,
    search,
}: GhostListInput) {
    const conditions = [isNull(summoners.playerId)]

    if (search) {
        const combined = or(
            summonerFilter(search),
            ilike(summoners.tagLine, prefixPattern(search))
        )
        if (combined) conditions.push(combined)
    }

    if (region) {
        conditions.push(eq(summoners.region, region.toUpperCase()))
    }

    const where = and(...conditions)

    const [rows, [counted]] = await Promise.all([
        db
            .select({
                gameName: summoners.gameName,
                id: summoners.id,
                leaguePoints: summoners.leaguePoints,
                losses: summoners.losses,
                profileIcon: summoners.profileIcon,
                rank: summoners.rank,
                region: summoners.region,
                summonerLevel: summoners.summonerLevel,
                tagLine: summoners.tagLine,
                wins: summoners.wins,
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
                desc(summoners.leaguePoints)
            )
            .limit(limit)
            .offset(offset),
        db.select({ total: countFn() }).from(summoners).where(where),
    ])

    const data = rows.map(row => ({
        gameName: row.gameName,
        id: row.id,
        leaguePoints: row.leaguePoints,
        losses: row.losses,
        profileIcon: row.profileIcon,
        rank: row.rank,
        region: {
            code: row.region,
            name: row.region,
        },
        summonerLevel: row.summonerLevel,
        tagLine: row.tagLine,
        wins: row.wins,
    }))

    const [freshest] = await db
        .select({ updatedAt: summoners.updatedAt })
        .from(summoners)
        .where(isNull(summoners.playerId))
        .orderBy(desc(summoners.updatedAt))
        .limit(1)

    return {
        data,
        lastUpdated: freshest?.updatedAt ?? null,
        total: counted?.total ?? 0,
    }
}
