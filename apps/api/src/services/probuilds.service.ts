import { db, matchInfo, matchList, teamMatchInfo, summoners, players } from '@prosbase/db'
import { eq, and, desc, sql, count as countFn, type SQL, or, ilike, inArray } from 'drizzle-orm'

export async function getProbuilds(filters: any) {
    const limit = Number(filters.limit) || 20
    const offset = (Number(filters.page || 1) - 1) * limit

    const conditions: SQL[] = []

    if (filters.championId) {
        conditions.push(eq(matchInfo.championId, Number(filters.championId)))
    }

    if (filters.region) {
        conditions.push(eq(summoners.region, filters.region.toUpperCase()))
    }

    if (filters.role) {
        conditions.push(eq(sql`LOWER(${matchInfo.teamPosition})`, filters.role.toLowerCase()))
    }

    const where = and(...conditions)

    const [rows, [{ total }]] = await Promise.all([
        db
            .select({
                matchId: matchList.matchId,
                gameDuration: matchList.gameId, 
                gameCreation: matchList.gameCreation,
                championId: matchInfo.championId,
                win: matchInfo.win,
                kills: matchInfo.kills,
                deaths: matchInfo.deaths,
                assists: matchInfo.assists,
                totalMinionsKilled: matchInfo.totalMinionsKilled,
                neutralMinionsKilled: matchInfo.neutralMinionsKilled,
                item0: matchInfo.item0,
                item1: matchInfo.item1,
                item2: matchInfo.item2,
                item3: matchInfo.item3,
                item4: matchInfo.item4,
                item5: matchInfo.item5,
                item6: matchInfo.item6,
                summoner1Id: matchInfo.summoner1Id,
                summoner2Id: matchInfo.summoner2Id,
                perks: matchInfo.perks,
                rosterName: players.rosterName,
                playerSlug: players.slug,
                playerPhoto: players.photo,
                region: summoners.region,
            })
            .from(matchInfo)
            .innerJoin(matchList, eq(matchInfo.matchListId, matchList.id))
            .innerJoin(summoners, eq(matchInfo.summonerId, summoners.id))
            .innerJoin(players, eq(summoners.playerId, players.id))
            .where(where)
            .orderBy(desc(matchList.gameCreation))
            .limit(limit)
            .offset(offset),
        db
            .select({ total: countFn() })
            .from(matchInfo)
            .innerJoin(summoners, eq(matchInfo.summonerId, summoners.id))
            .where(where)
    ])

    return { data: rows, total: Number(total) }
}

export async function getProbuildDetail(matchId: string) {
    // Placeholder for probuild detail logic
    return null
}
