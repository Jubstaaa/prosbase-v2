import { db, summoners, players, matchInfo, playerPentakillVideos } from '@prosbase/db'
import { eq, desc, sql, and, gte, inArray } from 'drizzle-orm'
import type { PgSelect } from 'drizzle-orm/pg-core'
import { invalidatePlayerCaches } from '../../middleware/cache.ts'
import { NotFoundError } from '../../lib/errors.ts'
import { findSummonerPuuids, playerFilter } from '../../lib/search-filters.ts'
import { getLatestPatch } from '../probuilds/probuilds.service.ts'
import { pentakillColumns } from '../pentakills/pentakills.service.ts'
import type { PentakillVideoInput } from './admin-schemas.ts'

interface PentakillListFilters {
    search?: string
    limit: number
    offset: number
}

// Unlike the public list, review also shows pentakills on accounts no player claims yet.
function joinPentakillAccounts<Query extends PgSelect>(query: Query) {
    return query.innerJoin(summoners, eq(matchInfo.summonerId, summoners.id)).leftJoin(players, eq(summoners.playerId, players.id))
}

export async function listPentakills({ search, limit, offset }: PentakillListFilters) {
    // Only the current patch is reviewed; older pentakills are never shown here.
    const patch = await getLatestPatch()
    const conditions = [gte(matchInfo.pentaKills, 1)]
    if (patch) conditions.push(eq(matchInfo.patch, patch))
    if (search) {
        conditions.push(inArray(matchInfo.summonerId, await findSummonerPuuids(search)))
    }

    const whereClause = and(...conditions)

    const [rows, [counted]] = await Promise.all([
        joinPentakillAccounts(
            db
                .select({ summonerId: matchInfo.summonerId, ...pentakillColumns })
                .from(matchInfo)
                .$dynamic(),
        )
            .where(whereClause)
            .orderBy(desc(matchInfo.createdAt))
            .limit(limit)
            .offset(offset),
        joinPentakillAccounts(
            db
                .select({ total: sql<number>`count(*)` })
                .from(matchInfo)
                .$dynamic(),
        ).where(whereClause),
    ])

    return { rows, patch, total: Number(counted?.total ?? 0) }
}

export async function listPentakillVideos({ search, limit, offset }: PentakillListFilters) {
    const whereClause = search ? playerFilter(search) : undefined

    const [rows, [counted]] = await Promise.all([
        db
            .select({
                id: playerPentakillVideos.id,
                url: playerPentakillVideos.url,
                championId: playerPentakillVideos.championId,
                createdAt: playerPentakillVideos.createdAt,
                updatedAt: playerPentakillVideos.updatedAt,
                playerId: players.id,
                playerSlug: players.slug,
                playerRosterName: players.rosterName,
                playerPhoto: players.photo,
            })
            .from(playerPentakillVideos)
            .innerJoin(players, eq(playerPentakillVideos.playerId, players.id))
            .where(whereClause)
            .orderBy(desc(playerPentakillVideos.createdAt), desc(playerPentakillVideos.id))
            .limit(limit)
            .offset(offset),
        db
            .select({ total: sql<number>`count(*)` })
            .from(playerPentakillVideos)
            .innerJoin(players, eq(playerPentakillVideos.playerId, players.id))
            .where(whereClause),
    ])

    return { rows, total: Number(counted?.total ?? 0) }
}

export async function createPentakillVideo(input: PentakillVideoInput) {
    const [created] = await db.insert(playerPentakillVideos).values(input).returning()

    await invalidatePlayerCaches()
    return created
}

export async function updatePentakillVideo(id: number, input: PentakillVideoInput) {
    const [updated] = await db
        .update(playerPentakillVideos)
        .set({ ...input, updatedAt: new Date() })
        .where(eq(playerPentakillVideos.id, id))
        .returning()

    if (!updated) throw new NotFoundError('Pentakill video not found')
    await invalidatePlayerCaches()
    return updated
}

export async function deletePentakillVideo(id: number) {
    const deleted = await db
        .delete(playerPentakillVideos)
        .where(eq(playerPentakillVideos.id, id))
        .returning({ id: playerPentakillVideos.id })
    if (deleted.length === 0) throw new NotFoundError('Pentakill video not found')
    await invalidatePlayerCaches()
}
