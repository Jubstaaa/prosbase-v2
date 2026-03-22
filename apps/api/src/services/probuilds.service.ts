import { db, matchInfo, matchList, teamMatchInfo, summoners, players } from '@prosbase/db'
import { eq, and, desc, sql, count as countFn, type SQL } from 'drizzle-orm'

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

    const where = conditions.length > 0 ? and(...conditions) : undefined

    const [rows, [{ total }]] = await Promise.all([
        db
            .select({
                matchId: matchList.matchId,
                gameDurationSeconds: matchList.gameDurationSeconds,
                gameStartTime: matchList.gameStartTime,
                championId: matchInfo.championId,
                teamId: matchInfo.teamId,
                kills: matchInfo.kills,
                deaths: matchInfo.deaths,
                assists: matchInfo.assists,
                totalMinionsKilled: matchInfo.totalMinionsKilled,
                totalAllyJungleMinionsKilled: matchInfo.totalAllyJungleMinionsKilled,
                totalEnemyJungleMinionsKilled: matchInfo.totalEnemyJungleMinionsKilled,
                item0: matchInfo.item0,
                item1: matchInfo.item1,
                item2: matchInfo.item2,
                item3: matchInfo.item3,
                item4: matchInfo.item4,
                item5: matchInfo.item5,
                item6: matchInfo.item6,
                summoner1Id: matchInfo.summoner1Id,
                summoner2Id: matchInfo.summoner2Id,
                primaryStyle: matchInfo.primaryStyle,
                primaryPerk1: matchInfo.primaryPerk1,
                primaryPerk2: matchInfo.primaryPerk2,
                primaryPerk3: matchInfo.primaryPerk3,
                primaryPerk4: matchInfo.primaryPerk4,
                subStyle: matchInfo.subStyle,
                subPerk1: matchInfo.subPerk1,
                subPerk2: matchInfo.subPerk2,
                rosterName: players.rosterName,
                playerSlug: players.slug,
                playerPhoto: players.photo,
                region: summoners.region,
                win: teamMatchInfo.win,
            })
            .from(matchInfo)
            .innerJoin(matchList, eq(matchInfo.matchListId, matchList.id))
            .innerJoin(teamMatchInfo, and(
                eq(teamMatchInfo.matchListId, matchList.id),
                eq(teamMatchInfo.teamId, matchInfo.teamId),
            ))
            .innerJoin(summoners, eq(matchInfo.summonerId, summoners.id))
            .innerJoin(players, eq(summoners.playerId, players.id))
            .where(where)
            .orderBy(desc(matchList.gameStartTime))
            .limit(limit)
            .offset(offset),
        db
            .select({ total: countFn() })
            .from(matchInfo)
            .innerJoin(summoners, eq(matchInfo.summonerId, summoners.id))
            .innerJoin(players, eq(summoners.playerId, players.id))
            .where(where),
    ])

    return { data: rows, total: Number(total) }
}

export async function getProbuildDetail(matchId: string, summonerId?: number) {
    return null
}
