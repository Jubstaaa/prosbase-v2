import { db } from '@prosbase/db'
import { matchInfo, matchList, summoners, players, playerPentakillVideos } from '@prosbase/db'
import { eq, gte, desc, and, isNull, or } from 'drizzle-orm'
import { paginateRows } from '../lib/utils.ts'
import { playerSlugIs } from '../lib/player-slug.ts'
import { playerFilter, summonerFilter } from '../lib/search-filters.ts'

export async function getPentakills(filters: {
    search?: string
    limit: number
    offset: number
}) {
    const conditions = [gte(matchInfo.pentaKills, 1), isNull(players.deathdate)]

    if (filters.search) {
        conditions.push(or(summonerFilter(filters.search), playerFilter(filters.search))!)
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

export async function getPentakillVideos(filters: {
    playerSlug?: string
    limit: number
    offset: number
}) {
    const conditions = [isNull(players.deathdate)]

    if (filters.playerSlug) {
        conditions.push(playerSlugIs(filters.playerSlug))
    }

    const rows = await db
        .select({
            id: playerPentakillVideos.id,
            championId: playerPentakillVideos.championId,
            url: playerPentakillVideos.url,
            createdAt: playerPentakillVideos.createdAt,
            playerRosterName: players.rosterName,
            playerPhoto: players.photo,
            playerSlug: players.slug,
        })
        .from(playerPentakillVideos)
        .innerJoin(players, eq(playerPentakillVideos.playerId, players.id))
        .where(and(...conditions))
        .orderBy(desc(playerPentakillVideos.createdAt), desc(playerPentakillVideos.id))
        .limit(filters.limit + 1)
        .offset(filters.offset)

    return paginateRows(rows, filters.limit, filters.offset)
}
