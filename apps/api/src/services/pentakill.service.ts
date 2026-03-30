import { db } from '@prosbase/db'
import { matchInfo, matchList, summoners, players } from '@prosbase/db'
import { eq, gte, desc, ilike, and, count as countFn, isNull } from 'drizzle-orm'

export async function getPentakills(filters: {
    search?: string
    limit: number
    offset: number
}) {
    const conditions = [gte(matchInfo.pentaKills, 1), eq(players.isRetired, false), isNull(players.deathdate)]

    if (filters.search) {
        conditions.push(ilike(summoners.gameName, `%${filters.search}%`))
    }

    const [rows, [{ total }]] = await Promise.all([
        db
            .select({
                kills: matchInfo.kills,
                assists: matchInfo.assists,
                deaths: matchInfo.deaths,
                pentaKills: matchInfo.pentaKills,
                championId: matchInfo.championId,
                createdAt: matchInfo.createdAt,
                summonerGameName: summoners.gameName,
                summonerTagLine: summoners.tagLine,
                playerRosterName: players.rosterName,
                playerPhoto: players.photo,
                playerSlug: players.slug,
            })
            .from(matchInfo)
            .innerJoin(summoners, eq(matchInfo.summonerId, summoners.id))
            .innerJoin(players, eq(summoners.playerId, players.id))
            .where(and(...conditions))
            .orderBy(desc(matchInfo.createdAt))
            .limit(filters.limit)
            .offset(filters.offset),
        db
            .select({ total: countFn() })
            .from(matchInfo)
            .innerJoin(summoners, eq(matchInfo.summonerId, summoners.id))
            .innerJoin(players, eq(summoners.playerId, players.id))
            .where(and(...conditions)),
    ])

    return { data: rows, total: Number(total) }
}
