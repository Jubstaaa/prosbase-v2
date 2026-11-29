import { db } from '@prosbase/db'
import {
    matchInfo,
    playerPentakillVideos,
    players,
    summoners,
} from '@prosbase/db'
import { and, desc, eq, gte, inArray, isNull } from 'drizzle-orm'

import { playerSlugIs } from '../../domain/player-slug.ts'
import { paginateRows } from '../../lib/pagination.ts'
import { findSummonerPuuids } from '../../lib/sql/search-filters.ts'

export const pentakillColumns = {
    assists: matchInfo.assists,
    championId: matchInfo.championId,
    createdAt: matchInfo.createdAt,
    deaths: matchInfo.deaths,
    kills: matchInfo.kills,
    pentaKills: matchInfo.pentaKills,
    playerPhoto: players.photo,
    playerRosterName: players.rosterName,
    playerSlug: players.slug,
    summonerGameName: summoners.gameName,
    summonerTagLine: summoners.tagLine,
}

export async function getPentakills(filters: {
    limit: number
    offset: number
    search?: string | undefined
}) {
    const conditions = [gte(matchInfo.pentaKills, 1), isNull(players.deathdate)]

    if (filters.search) {
        const puuids = await findSummonerPuuids(filters.search)
        if (puuids.length === 0)
            return paginateRows([], filters.limit, filters.offset)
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

export async function getPentakillVideos(filters: {
    limit: number
    offset: number
    playerSlug?: string | undefined
}) {
    const conditions = [isNull(players.deathdate)]

    if (filters.playerSlug) {
        conditions.push(playerSlugIs(filters.playerSlug))
    }

    const rows = await db
        .select({
            championId: playerPentakillVideos.championId,
            createdAt: playerPentakillVideos.createdAt,
            id: playerPentakillVideos.id,
            playerPhoto: players.photo,
            playerRosterName: players.rosterName,
            playerSlug: players.slug,
            url: playerPentakillVideos.url,
        })
        .from(playerPentakillVideos)
        .innerJoin(players, eq(playerPentakillVideos.playerId, players.id))
        .where(and(...conditions))
        .orderBy(
            desc(playerPentakillVideos.createdAt),
            desc(playerPentakillVideos.id)
        )
        .limit(filters.limit + 1)
        .offset(filters.offset)

    return paginateRows(rows, filters.limit, filters.offset)
}
