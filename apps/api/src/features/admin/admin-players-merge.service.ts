import {
    db,
    playerNationalities,
    playerPentakillVideos,
    players,
    playerSocialLinks,
    summoners,
} from '@prosbase/db'
import { and, eq, inArray, sql } from 'drizzle-orm'

import type { Transaction } from './admin-players.service.ts'

import { NotFoundError } from '../../lib/errors.ts'
import { invalidatePlayerCaches } from '../../middleware/cache.ts'

export async function mergeManualPlayer(
    manualPlayerId: number,
    targetPlayerId: number
) {
    const manualPlayer = await db.query.players.findFirst({
        columns: { id: true, rosterName: true, slug: true },
        where: and(
            eq(players.id, manualPlayerId),
            eq(players.source, 'manual')
        ),
    })

    const targetPlayer = await db.query.players.findFirst({
        columns: { id: true, rosterName: true, slug: true },
        where: and(
            eq(players.id, targetPlayerId),
            eq(players.source, 'fandom')
        ),
    })

    if (!manualPlayer) throw new NotFoundError('Manual player not found')
    if (!targetPlayer) throw new NotFoundError('Target fandom player not found')

    await db.transaction(async tx => {
        await tx
            .update(summoners)
            .set({ playerId: targetPlayer.id, updatedAt: new Date() })
            .where(eq(summoners.playerId, manualPlayer.id))

        await movePentakillVideos(tx, manualPlayer.id, targetPlayer.id)

        await tx.execute(sql`
            INSERT INTO ${playerSocialLinks} (player_id, platform, link)
            SELECT ${targetPlayer.id}, platform, link FROM ${playerSocialLinks} WHERE player_id = ${manualPlayer.id}
            ON CONFLICT (player_id, platform) DO NOTHING
        `)
        await tx.execute(sql`
            INSERT INTO ${playerNationalities} (player_id, country_code)
            SELECT ${targetPlayer.id}, country_code FROM ${playerNationalities} WHERE player_id = ${manualPlayer.id}
            ON CONFLICT (player_id, country_code) DO NOTHING
        `)
        await tx
            .update(players)
            .set({
                womenLeague: sql`coalesce(${players.womenLeague}, (select women_league from ${players} where id = ${manualPlayer.id}))`,
            })
            .where(eq(players.id, targetPlayer.id))

        await tx.delete(players).where(eq(players.id, manualPlayer.id))
    })

    await invalidatePlayerCaches()
}

async function movePentakillVideos(
    tx: Transaction,
    fromPlayerId: number,
    toPlayerId: number
) {
    const videos = await tx
        .select({
            championId: playerPentakillVideos.championId,
            id: playerPentakillVideos.id,
            playerId: playerPentakillVideos.playerId,
            url: playerPentakillVideos.url,
        })
        .from(playerPentakillVideos)
        .where(
            inArray(playerPentakillVideos.playerId, [fromPlayerId, toPlayerId])
        )

    const videoKey = (video: { championId: number; url: string }) =>
        `${video.championId} ${video.url}`
    const targetHas = new Set(
        videos.filter(video => video.playerId === toPlayerId).map(videoKey)
    )
    const movable = videos
        .filter(
            video =>
                video.playerId === fromPlayerId &&
                !targetHas.has(videoKey(video))
        )
        .map(video => video.id)
    if (movable.length === 0) return

    await tx
        .update(playerPentakillVideos)
        .set({ playerId: toPlayerId, updatedAt: new Date() })
        .where(inArray(playerPentakillVideos.id, movable))
}
