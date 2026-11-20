import { db } from '@prosbase/db'
import { matchInfo, summoners, players, playerPentakillVideos } from '@prosbase/db'
import { eq, gte, desc, and, inArray, isNull } from 'drizzle-orm'
import { paginateRows } from '../../lib/pagination.ts'
import { playerSlugIs } from '../../lib/player-slug.ts'
import { findSummonerPuuids } from '../../lib/search-filters.ts'

// A pentakill row as the public list and the dashboard's review list show it.
export const pentakillColumns = {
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
}

export async function getPentakills(filters: { search?: string; limit: number; offset: number }) {
    const conditions = [gte(matchInfo.pentaKills, 1), isNull(players.deathdate)]

    if (filters.search) {
        const puuids = await findSummonerPuuids(filters.search)
        if (puuids.length === 0) return paginateRows([], filters.limit, filters.offset)
        conditions.push(inArray(matchInfo.summonerId, puuids))
    }

    const rows = await db
        .select(pentakillColumns)
        .from(matchInfo)
        .innerJoin(summoners, eq(matchInfo.summonerId, summoners.id))
        .innerJoin(players, eq(summoners.playerId, players.id))
        .where(and(...conditions))
        .orderBy(desc(matchInfo.createdAt))
        .limit(filters.limit + 1)
        .offset(filters.offset)

    return paginateRows(rows, filters.limit, filters.offset)
}

export async function getPentakillVideos(filters: { playerSlug?: string; limit: number; offset: number }) {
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
