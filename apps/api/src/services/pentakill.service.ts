import { db } from '@prosbase/db'
import { matchInfo, matchList, summoners, players, champions } from '@prosbase/db'
import { eq, gte, desc, like, and } from 'drizzle-orm'

export async function getPentakills(filters: {
    search?: string
    limit: number
    offset: number
}) {
    const conditions = [gte(matchInfo.pentaKills, 1)]

    if (filters.search) {
        conditions.push(like(summoners.gameName, `%${filters.search}%`))
    }

    return db
        .select({
            kills: matchInfo.kills,
            assists: matchInfo.assists,
            deaths: matchInfo.deaths,
            pentaKills: matchInfo.pentaKills,
            createdAt: matchInfo.createdAt,
            summonerGameName: summoners.gameName,
            summonerTagLine: summoners.tagLine,
            playerRosterName: players.rosterName,
            playerPhoto: players.photo,
            playerSlug: players.slug,
            championName: champions.name,
            championImage: champions.image,
            championSlug: champions.slug,
        })
        .from(matchInfo)
        .innerJoin(summoners, eq(matchInfo.summonerId, summoners.id))
        .innerJoin(players, eq(summoners.playerId, players.id))
        .innerJoin(champions, eq(matchInfo.championId, champions.id))
        .where(and(...conditions))
        .orderBy(desc(matchInfo.createdAt))
        .limit(filters.limit)
        .offset(filters.offset)
}
