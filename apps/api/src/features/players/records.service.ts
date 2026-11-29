import type { PlayerPeak } from '@prosbase/shared/player'

import { db } from '@prosbase/db'
import { and } from 'drizzle-orm'

import { playerSlugIs } from '../../domain/player-slug.ts'
import { loadPeakHistory, toPeak } from './peaks.ts'
import { playerNotFound, visiblePlayerCondition } from './visibility.ts'

export async function getPlayerRecords(slug: string) {
    const player = await db.query.players.findFirst({
        where: and(playerSlugIs(slug), visiblePlayerCondition()),
    })
    if (!player) throw playerNotFound()

    const archived = (await loadPeakHistory(player.id)).filter(
        row => row.splitId !== null
    )
    const seasonsById = new Map<
        number,
        {
            seasonId: number
            seasonName: string
            seasonOrder: number
            seasonPeak: PlayerPeak
            splits: {
                peak: PlayerPeak
                splitId: number
                splitName: string
                splitOrder: number
            }[]
        }
    >()

    for (const row of archived) {
        const { seasonId, seasonName, seasonOrder, splitId, splitOrder } = row
        if (
            seasonId === null ||
            seasonName === null ||
            seasonOrder === null ||
            splitId === null ||
            splitOrder === null
        )
            continue
        const season = seasonsById.get(seasonId) ?? {
            seasonId,
            seasonName,
            seasonOrder,
            seasonPeak: toPeak(row),
            splits: [],
        }
        if (!season.splits.some(split => split.splitId === splitId)) {
            season.splits.push({
                peak: toPeak(row),
                splitId,
                splitName: row.splitName ?? `Split ${splitOrder}`,
                splitOrder,
            })
        }
        seasonsById.set(seasonId, season)
    }

    const seasonsList = [...seasonsById.values()]
        .sort((a, b) => a.seasonOrder - b.seasonOrder)
        .map(season => ({
            ...season,
            splits: season.splits.sort((a, b) => a.splitOrder - b.splitOrder),
        }))
    const allTimePeak = toPeak(archived[0])

    return {
        allTimePeak,
        playerId: player.id,
        playerSlug: player.slug,
        seasons: seasonsList,
    }
}
