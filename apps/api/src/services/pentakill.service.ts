import { db } from '@prosbase/db'
import { matchInfo, matchList, summoners, players } from '@prosbase/db'
import { eq, gte, desc, ilike, and, isNull } from 'drizzle-orm'
import { paginateRows } from '../lib/utils.ts'

export async function getPentakills(filters: {
    search?: string
    limit: number
    offset: number
}) {
    const conditions = [gte(matchInfo.pentaKills, 1), isNull(players.deathdate)]

    if (filters.search) {
        conditions.push(ilike(summoners.gameName, `%${filters.search}%`))
    }

    const rows = await db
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
        .limit(filters.limit + 1)
        .offset(filters.offset)

    return paginateRows(rows, filters.limit, filters.offset)
}
