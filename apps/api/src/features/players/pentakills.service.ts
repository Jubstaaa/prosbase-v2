import { db, playerPentakillVideos } from '@prosbase/db'
import { desc, eq } from 'drizzle-orm'

import { findVisiblePlayerId, playerNotFound } from './visibility.ts'

export async function getPlayerPentakillsBySlug(slug: string) {
    const playerId = await findVisiblePlayerId(slug)
    if (playerId === null) throw playerNotFound()

    const rows = await db
        .select({
            championId: playerPentakillVideos.championId,
            createdAt: playerPentakillVideos.createdAt,
            id: playerPentakillVideos.id,
            updatedAt: playerPentakillVideos.updatedAt,
            url: playerPentakillVideos.url,
        })
        .from(playerPentakillVideos)
        .where(eq(playerPentakillVideos.playerId, playerId))
        .orderBy(
            desc(playerPentakillVideos.createdAt),
            desc(playerPentakillVideos.id)
        )

    return {
        data: rows,
        total: rows.length,
    }
}

export async function playerHasPentakills(slug: string): Promise<boolean> {
    const playerId = await findVisiblePlayerId(slug)
    if (playerId === null) return false
    const rows = await db
        .select({ id: playerPentakillVideos.id })
        .from(playerPentakillVideos)
        .where(eq(playerPentakillVideos.playerId, playerId))
        .limit(1)
    return rows.length > 0
}
